/*
 * Proves that a user can install the registry. Serves a fresh build of it,
 * copies a stock project to a temporary folder, adds every item with the real
 * shadcn CLI, adds the code shown in the docs, and builds the project.
 *
 *   bun scripts/check-install.ts [react|effect] [--keep]
 */
import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CATALOG, FRAMEWORKS, type Framework } from "./catalog";
import { buildCatalog, itemPath, ROOT } from "./registry";
import { json } from "./write";

const keep = process.argv.includes("--keep");
const only = FRAMEWORKS.filter((each) => process.argv.includes(each));

const run = (cwd: string, command: string, ...args: string[]) => {
  const done = spawnSync(command, args, { cwd, encoding: "utf8" });
  if (done.status === 0) return done.stdout;
  throw new Error(
    `${command} ${args.join(" ")} failed\n${done.stdout}\n${done.stderr}`,
  );
};

async function check(framework: Framework) {
  const files = new Map<string, unknown>();
  // `spawnSync` would stop this process from answering, so it has its own.
  const port = 5292;
  for (const [path, value] of buildCatalog(
    framework,
    `http://localhost:${port}`,
  )) {
    files.set(path, value);
  }
  const work = mkdtempSync(join(tmpdir(), `brick-ui-${framework}-`));
  const site = join(work, "site.json");
  writeFileSync(site, JSON.stringify(Object.fromEntries(files)));
  const server = Bun.spawn(
    ["bun", join(ROOT, "scripts/serve-json.ts"), site, String(port)],
    { stdout: "pipe" },
  );
  await server.stdout.getReader().read();

  const app = join(work, "app");
  try {
    cpSync(join(ROOT, `test/fixtures/${framework}-app`), app, {
      recursive: true,
    });
    const namespace = framework === "effect" ? "@brick-effect" : "@brick";
    const config = join(app, "components.json");
    writeFileSync(
      config,
      json({
        ...JSON.parse(readFileSync(config, "utf8")),
        registries: {
          [namespace]: `http://localhost:${port}/${itemPath(framework, "{name}")}`,
        },
      }),
    );
    run(app, "bun", "install");
    const cli = join(ROOT, "node_modules/shadcn/dist/index.js");
    const names = CATALOG.map((item) => `${namespace}/${item.name}`);
    run(app, "node", cli, "add", ...names, "--yes", "--overwrite");

    for (const file of new Set(
      CATALOG.flatMap((item) => [
        ...item[framework],
        ...(item.core ?? []).map((name) => `core/${name}.ts`),
      ]),
    )) {
      if (!existsSync(join(app, "src/components/brick", file))) {
        throw new Error(`The CLI did not write components/brick/${file}`);
      }
    }
    const css = readFileSync(join(app, "src/index.css"), "utf8");
    if (!css.includes("--color-brick-good: var(--brick-good)")) {
      throw new Error("The CLI did not add the status colours.");
    }
    // The catalog can be listed, which is what the shadcn MCP server does.
    const found = run(app, "node", cli, "search", namespace, "--limit", "50");
    if (!found.includes("approval-card")) {
      throw new Error("The catalog cannot be searched.");
    }

    run(app, "bun", "run", "build");
    console.log(
      `${framework}: ${names.length} items installed, typechecked and built`,
    );
  } finally {
    server.kill();
    if (keep) console.log(`kept ${app}`);
    else rmSync(work, { recursive: true, force: true });
  }
}

for (const framework of only.length > 0 ? only : FRAMEWORKS) {
  await check(framework);
}
