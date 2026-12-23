/*
 * Writes everything that is made from something else: the registry, the docs
 * pages, their Markdown, the search index and the sitemap. The dev server
 * reloads what changed.
 */
import { join } from "node:path";
import { buildDocs } from "./docs/build";
import { buildRegistry, ROOT } from "./registry";
import { json, writeTree } from "./write";

const { generated, served } = await buildDocs();
const registry = new Map(
  [...buildRegistry()].map(([path, value]) => [path, json(value)]),
);

writeTree(join(ROOT, "src/generated"), generated);
writeTree(join(ROOT, "public/r"), registry);
for (const folder of ["docs/", "kits/"]) {
  writeTree(
    join(ROOT, "public", folder),
    new Map(
      [...served]
        .filter(([path]) => path.startsWith(folder))
        .map(([path, content]) => [path.slice(folder.length), content]),
    ),
  );
}
for (const [path, content] of served) {
  if (!path.includes("/")) await Bun.write(join(ROOT, "public", path), content);
}
const pages = [...generated.keys()].filter((path) => path.startsWith("pages/"));
console.log(`${registry.size} registry files and ${pages.length} docs pages`);
