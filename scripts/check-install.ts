/*
 * Proves that a user can install both catalogs. Serves a fresh build of them,
 * copies a stock project for each framework to a temporary folder, adds every
 * item with the real shadcn CLI, adds all the code shown in the docs, and
 * builds the project.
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
import { hasExample, samplesOf, SUFFIX } from "./docs/samples";
import {
  buildRegistry,
  catalogOf,
  filesOf,
  NAMESPACE,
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

const PORT = 5292;
const origin = `http://localhost:${PORT}`;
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
  const items = catalogOf(framework);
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

  let shown = 0;
  for (const item of items.filter(hasExample)) {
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
  console.log(
    `${framework}: ${items.length} items installed in a stock project, which builds with all ${shown} code samples of the docs`,
  );
}

try {
  for (const framework of FRAMEWORKS) {
    await check(framework);
    for (const kit of catalogOf(framework).filter((item) => item.kit)) {
      await checkKit(framework, kit);
    }
  }
} finally {
  server.kill();
  if (keep) console.log(`kept ${work}`);
  else rmSync(work, { recursive: true, force: true });
}
