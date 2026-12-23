/*
 * Proves that a user can install the registry. Serves a fresh build of it,
 * copies a stock project to a temporary folder, adds every item with the real
 * shadcn CLI, adds all the code shown in the docs, and builds the project.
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
import { CATALOG } from "./catalog";
import { hasExample, samplesOf } from "./docs/samples";
import { buildRegistry, ROOT } from "./registry";

const keep = process.argv.includes("--keep");
const run = (cwd: string, command: string, ...args: string[]) => {
  const done = spawnSync(command, args, { cwd, encoding: "utf8" });
  if (done.status === 0) return done.stdout;
  throw new Error(
    `${command} ${args.join(" ")} failed\n${done.stdout}\n${done.stderr}`,
  );
};

const PORT = 5292;
const work = mkdtempSync(join(tmpdir(), "brick-ui-"));
const app = join(work, "app");
const site = join(work, "site.json");
writeFileSync(
  site,
  JSON.stringify(Object.fromEntries(buildRegistry(`http://localhost:${PORT}`))),
);
// `spawnSync` stops this process from answering, so the server has its own.
const server = Bun.spawn(
  ["bun", join(ROOT, "scripts/serve-json.ts"), site, String(PORT)],
  { stdout: "pipe" },
);
await server.stdout.getReader().read();

try {
  cpSync(join(ROOT, "test/fixtures/react-app"), app, { recursive: true });
  run(app, "bun", "install");

  const cli = join(ROOT, "node_modules/shadcn/dist/index.js");
  // The commands of the Installation page.
  run(
    app,
    "node",
    cli,
    "registry",
    "add",
    `@brick=http://localhost:${PORT}/r/{name}.json`,
  );
  const names = CATALOG.map((item) => `@brick/${item.name}`);
  const utils = readFileSync(join(app, "src/lib/utils.ts"), "utf8");
  run(app, "node", cli, "add", ...names, "--yes");
  if (readFileSync(join(app, "src/lib/utils.ts"), "utf8") !== utils) {
    throw new Error("The CLI changed the project's own lib/utils.ts.");
  }

  for (const file of CATALOG.flatMap((item) => item.files)) {
    if (!existsSync(join(app, "src/components/brick", file))) {
      throw new Error(`The CLI did not write components/brick/${file}`);
    }
  }
  const css = readFileSync(join(app, "src/index.css"), "utf8");
  if (!css.includes("--color-brick-good: var(--brick-good)")) {
    throw new Error("The CLI did not add the status colours.");
  }
  // The registry can be listed, which is what the shadcn MCP server does.
  const found = run(app, "node", cli, "search", "@brick", "--limit", "50");
  if (!found.includes("request-log")) {
    throw new Error("The registry cannot be searched.");
  }

  let shown = 0;
  for (const item of CATALOG.filter(hasExample)) {
    for (const [state, code] of await samplesOf(item.name)) {
      mkdirSync(join(app, "src/examples", item.name), { recursive: true });
      writeFileSync(join(app, "src/examples", item.name, `${state}.tsx`), code);
      shown++;
    }
  }
  const snippets = join(ROOT, "content/snippets");
  cpSync(snippets, join(app, "src/snippets"), { recursive: true });
  shown += readdirSync(snippets).length;

  run(app, "bun", "run", "build");
  console.log(
    `${names.length} items installed in a stock project, which builds with all ${shown} code samples of the docs`,
  );
} finally {
  server.kill();
  if (keep) console.log(`kept ${app}`);
  else rmSync(work, { recursive: true, force: true });
}
