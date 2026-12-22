import { readFileSync } from "node:fs";
import { join } from "node:path";
import { registryItemSchema, registrySchema } from "shadcn/schema";
import { REGISTRY_ORIGIN } from "../registry/origin";
import {
  CATALOG,
  RANGES,
  STATUS_COLOURS,
  withUses,
  type CatalogItem,
  type Framework,
} from "./catalog";

export const ROOT = join(import.meta.dirname, "..");
const SOURCE = join(ROOT, "registry");

/** `r/button.json` for React, `r/effect/button.json` for Effect. */
export const itemPath = (framework: Framework, name: string) =>
  `r/${framework === "effect" ? "effect/" : ""}${name}.json`;

export type RegistryFile = {
  path: string;
  type: string;
  target: string;
  content: string;
};

function filesOf(item: CatalogItem, framework: Framework): RegistryFile[] {
  const own = item[framework].map((file) => [`${framework}/${file}`, file]);
  const core = (item.core ?? []).map((file) => [
    `core/${file}.ts`,
    `core/${file}.ts`,
  ]);
  return [...own, ...core].map(([source, target]) => ({
    path: `registry/${source}`,
    type: target!.includes("core/") ? "registry:lib" : "registry:component",
    // The project decides where its components live. Below that, every file
    // sits where the relative imports of the others expect it.
    target: `@components/brick/${target}`,
    content: readFileSync(join(SOURCE, source!), "utf8").replaceAll(
      /(from |import )"\.\.\/core\//g,
      '$1"./core/',
    ),
  }));
}

/** Fails when a file imports one that would not be installed with it. */
function checkImports(item: CatalogItem, framework: Framework) {
  const installed = new Set(
    withUses(item.name).flatMap((each) => [
      ...each[framework].map((file) => file.replace(/\.tsx?$/, "")),
      ...(each.core ?? []).map((file) => `core/${file}`),
    ]),
  );
  const packages = new Set<string>(
    withUses(item.name).flatMap((each) => each.npm[framework]),
  );
  for (const file of filesOf(item, framework)) {
    const inCore = file.target.includes("/core/");
    for (const [, name] of file.content.matchAll(/ from "([^"]+)"/g)) {
      if (name!.startsWith(".")) {
        const path = name!.replace(/^\.\//, inCore ? "core/" : "");
        if (!installed.has(path)) {
          throw new Error(`${file.path} imports ${name}, not in ${item.name}`);
        }
        continue;
      }
      if (inCore) throw new Error(`${file.path} is core and imports ${name}`);
      const bare = name!.split("/").slice(0, name!.startsWith("@") ? 2 : 1);
      if (bare[0] !== "react" && !packages.has(bare.join("/"))) {
        throw new Error(`${file.path} imports ${name}, not a dependency`);
      }
    }
  }
}

export function buildItem(
  item: CatalogItem,
  framework: Framework,
  origin = REGISTRY_ORIGIN,
) {
  checkImports(item, framework);
  const built = {
    $schema: "https://ui.shadcn.com/schema/registry-item.json",
    name: item.name,
    type: item.type,
    title: item.title,
    description: item.description,
    dependencies: item.npm[framework].map((name) => `${name}@${RANGES[name]}`),
    // Full addresses, so an item also installs in a project that has not set
    // up the namespace.
    registryDependencies: (item.uses ?? []).map(
      (name) => `${origin}/${itemPath(framework, name)}`,
    ),
    files: filesOf(item, framework),
    ...(item.name === "brick-lib" ? { cssVars: STATUS_COLOURS } : {}),
  };
  registryItemSchema.parse(built);
  return built;
}

/** The files of one catalog, by the path they are served at. */
export function buildCatalog(framework: Framework, origin = REGISTRY_ORIGIN) {
  const items = CATALOG.map((item) => buildItem(item, framework, origin));
  const index = {
    $schema: "https://ui.shadcn.com/schema/registry.json",
    name: framework === "effect" ? "brick-effect" : "brick",
    homepage: origin,
    // The index lists files without their content, as `shadcn build` does.
    items: items.map(({ $schema: _schema, files, ...item }) => ({
      ...item,
      files: files.map(({ content: _content, ...file }) => file),
    })),
  };
  registrySchema.parse(index);
  return new Map<string, unknown>([
    [itemPath(framework, "registry"), index],
    ...items.map((item) => [itemPath(framework, item.name), item] as const),
  ]);
}
