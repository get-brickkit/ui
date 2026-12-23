/*
 * Proves that a user can install both catalogs. Serves a fresh build of them,
 * copies a stock project for each framework to a temporary folder, adds every
 * published item with the real shadcn CLI and copies the files of the others,
 * adds all the code shown in the docs, and builds the project. It also runs
 * the commands of the Installation page for an update, and for a project from an
 * older shadcn without a terminal.
 *
 *   bun scripts/check-install.ts [--keep]
 */
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FRAMEWORKS, type CatalogItem, type Framework } from "./catalog";
import { textFor } from "./docs/build";
import { hasExample, samplesOf, SUFFIX } from "./docs/samples";
import {
  buildItem,
  buildRegistry,
  catalogOf,
  filesOf,
  NAMESPACE,
  publishedIn,
  registryUrl,
  ROOT,
} from "./registry";

const keep = process.argv.includes("--keep");
const run = (cwd: string, command: string, ...args: string[]) => {
  const done = spawnSync(command, args, { cwd, encoding: "utf8" });
  if (done.status === 0) return done.stdout;
  throw new Error(
    `${command} ${args.join(" ")} failed\n${done.stdout}\n${done.stderr}`,
  );
};

// The addresses are in the items, so the port has to be known before them.
const free = Bun.serve({
  hostname: "127.0.0.1",
  port: 0,
  fetch: () => new Response(),
});
const PORT = free.port;
await free.stop(true);
const origin = `http://127.0.0.1:${PORT}`;
const work = mkdtempSync(join(tmpdir(), "brick-ui-"));
const site = join(work, "site.json");
writeFileSync(site, JSON.stringify(Object.fromEntries(buildRegistry(origin))));
// `spawnSync` stops this process from answering, so the server has its own.
const server = Bun.spawn(
  ["bun", join(ROOT, "scripts/serve-json.ts"), site, String(PORT)],
  { stdout: "pipe" },
);
await server.stdout.getReader().read();
const cli = join(ROOT, "node_modules/shadcn/dist/index.js");

/** The first command of the Installation page that fits, without `npx shadcn@latest`. */
function documented(framework: Framework, fits: RegExp): string[] {
  const page = readFileSync(join(ROOT, "content/docs/installation.md"), "utf8");
  const [, command] = fits.exec(textFor(page, framework)) ?? [];
  if (!command) throw new Error(`Installation has no command like ${fits}.`);
  return command.split(" ");
}

/** What a stock project does not have yet. */
const PREPARE: Record<Framework, (app: string) => void> = {
  react: () => {},
  // What the Installation page says to write.
  effect: (app) => {
    const from = join(ROOT, "content/snippets/effect");
    cpSync(join(from, "components.json"), join(app, "components.json"));
    cpSync(join(from, "index.css"), join(app, "src/index.css"));
  },
};

/** A stock project that knows the registry, as the Installation page says. */
function project(name: string, framework: Framework) {
  const app = join(work, name);
  cpSync(join(ROOT, `test/fixtures/${framework}-app`), app, {
    recursive: true,
  });
  PREPARE[framework](app);
  run(app, "bun", "install");
  run(
    app,
    "node",
    cli,
    "registry",
    "add",
    `${NAMESPACE[framework]}=${registryUrl(framework, origin)}`,
  );
  return app;
}

/** One command gives a project the whole screen, and it builds. */
async function checkKit(framework: Framework, kit: CatalogItem) {
  const app = project(`${kit.name}-${framework}`, framework);
  run(app, "node", cli, "add", `${NAMESPACE[framework]}/${kit.name}`, "--yes");
  const [code] = (await samplesOf(kit.name, framework)).values();
  mkdirSync(join(app, "src/examples"), { recursive: true });
  writeFileSync(join(app, "src/examples", `kit.${SUFFIX[framework]}`), code!);
  // The page of the project is the screen, and nothing else.
  writeFileSync(
    join(app, `src/App.${SUFFIX[framework]}`),
    `export { Example as ${framework === "react" ? "default" : "App"} } from "./examples/kit";\n`,
  );
  run(app, "bun", "run", "build");
  console.log(
    `${framework}: ${kit.name} alone in a stock project, which builds`,
  );
}

async function check(framework: Framework) {
  const app = project(framework, framework);
  const namespace = NAMESPACE[framework];
  const items = publishedIn(framework);
  const utils = join(app, "src/lib/utils.ts");
  const before = existsSync(utils) && readFileSync(utils, "utf8");
  run(
    app,
    "node",
    cli,
    "add",
    ...items.map((item) => `${namespace}/${item.name}`),
    "--yes",
  );
  if ((existsSync(utils) && readFileSync(utils, "utf8")) !== before) {
    throw new Error("The CLI changed the project's own lib/utils.ts.");
  }

  for (const file of items.flatMap((item) => filesOf(item, framework))) {
    if (!existsSync(join(app, "src/components/brick", file))) {
      throw new Error(`The CLI did not write components/brick/${file}`);
    }
  }
  const css = readFileSync(join(app, "src/index.css"), "utf8");
  for (const line of [
    "--color-brick-good: var(--brick-good)",
    "--color-dither-blue: var(--dither-color-blue)",
    "--dither-cell: 3px",
  ]) {
    if (!css.includes(line)) throw new Error(`The CLI did not add ${line}.`);
  }
  // The registry can be listed, which is what the shadcn MCP server does.
  const found = run(app, "node", cli, "search", namespace, "--limit", "50");
  if (!found.includes("metric-card")) {
    throw new Error(`${namespace} cannot be searched.`);
  }
  if (framework === "effect") {
    const { dependencies } = JSON.parse(
      readFileSync(join(app, "package.json"), "utf8"),
    ) as { dependencies: Record<string, string> };
    const react = Object.keys(dependencies).filter((name) =>
      /react/.test(name),
    );
    if (react.length > 0) throw new Error(`It brought ${react.join(", ")}.`);
  }

  const all = catalogOf(framework);
  for (const item of all.filter((each) => !items.includes(each))) {
    for (const file of buildItem(item, framework, origin).files) {
      const to = join(
        app,
        file.target.replace("@components", "src/components"),
      );
      writeFileSync(to, file.content);
    }
  }

  let shown = 0;
  for (const item of all.filter(hasExample)) {
    const folder = join(app, "src/examples", item.name);
    mkdirSync(folder, { recursive: true });
    // The document that the samples of the API items read.
    writeFileSync(join(folder, "openapi.json"), "{}");
    for (const [state, code] of await samplesOf(item.name, framework)) {
      writeFileSync(join(folder, `${state}.${SUFFIX[framework]}`), code);
      shown++;
    }
  }
  for (const folder of [framework, "shared"]) {
    const snippets = join(ROOT, "content/snippets", folder);
    for (const file of readdirSync(snippets)) {
      if (/\.tsx?$/.test(file)) {
        cpSync(join(snippets, file), join(app, "src/snippets", file));
        shown++;
      }
    }
  }
  // The document that one of them reads.
  writeFileSync(join(app, "src/snippets/openapi.json"), "{}");

  run(app, "bun", "run", "build");

  // An update shows what is different in the file that the docs name.
  const update = documented(framework, /^::shadcn (add .+ --diff .+)$/m);
  const file = join(app, "src/components", update.at(-1)!);
  writeFileSync(file, `${readFileSync(file, "utf8")}// changed here\n`);
  if (!run(app, "node", cli, ...update).includes("changed here")) {
    throw new Error(`"${update.join(" ")}" does not show the difference.`);
  }
  console.log(
    `${framework}: ${items.length} items installed in a stock project, which builds with all ${shown} code samples of the docs`,
  );
}

/** What `shadcn init` wrote to lib/utils.ts before it had the package `cn`. */
const OLD_UTILS = `import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
`;

/** A project from an older shadcn, and nobody there to answer the CLI. */
function checkOlder() {
  const app = join(work, "older");
  cpSync(join(ROOT, "test/fixtures/react-app"), app, { recursive: true });
  const utils = join(app, "src/lib/utils.ts");
  writeFileSync(utils, OLD_UTILS);
  run(app, "bun", "add", "clsx", "tailwind-merge");
  const address = registryUrl("react", origin);
  run(app, "node", cli, "registry", "add", `@brick=${address}`);
  const add = documented("react", /^yes n \| npx shadcn@latest (.+)$/m);
  const component = join(
    app,
    "src/components",
    `${add[1]!.replace("@", "")}.tsx`,
  );

  run(app, "node", cli, ...add);
  if (existsSync(component)) {
    throw new Error(
      "The CLI no longer stops at lib/utils.ts. Say so in the docs.",
    );
  }
  run(app, "sh", "-c", 'yes n | node "$@"', "sh", cli, ...add);
  if (!existsSync(component)) {
    throw new Error(
      "The command for a project without a terminal adds nothing.",
    );
  }
  if (readFileSync(utils, "utf8") !== OLD_UTILS) {
    throw new Error("The CLI changed an older lib/utils.ts.");
  }
  writeFileSync(
    join(app, "src/App.tsx"),
    `import { TrafficChart } from "@/components/brick/traffic-chart";
export default () => <TrafficChart buckets={[]} bucketMs={1000} />;
`,
  );
  run(app, "bun", "run", "build");
  console.log(
    "older: an item goes into a project from an older shadcn without a terminal, and lib/utils.ts stays",
  );
}

try {
  for (const framework of FRAMEWORKS) {
    await check(framework);
    for (const kit of catalogOf(framework).filter((item) => item.kit)) {
      await checkKit(framework, kit);
    }
  }
  checkOlder();
} finally {
  server.kill();
  if (keep) console.log(`kept ${work}`);
  else rmSync(work, { recursive: true, force: true });
}
