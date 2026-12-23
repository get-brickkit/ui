import { readFileSync } from "node:fs";
import { join } from "node:path";
import { registryItemSchema, registrySchema } from "shadcn/schema";
import { REGISTRY_ORIGIN } from "../registry/origin";
import {
  CATALOG,
  PEERS,
  RANGES,
  REGISTRIES,
  STATUS_COLOURS,
  type CatalogItem,
} from "./catalog";

export const ROOT = join(import.meta.dirname, "..");

const sourceOf = (file: string) =>
  `registry/${file.startsWith("core/") ? "" : "react/"}${file}`;

const contentOf = (file: string) =>
  readFileSync(join(ROOT, sourceOf(file)), "utf8").replaceAll(
    /(from |import )"\.\.\/core\//g,
    // Installed, `core` is beside the components and not above them.
    '$1"./core/',
  );

const importsOf = (file: string) =>
  [...contentOf(file).matchAll(/(?:from|import) "([^"]+)"/g)].map(
    (match) => match[1]!,
  );

/** Which item each file is in, by its path without the extension. */
const owners = new Map<string, CatalogItem>();
for (const item of CATALOG) {
  for (const file of item.files) {
    const path = file.replace(/\.tsx?$/, "");
    if (owners.has(path)) throw new Error(`${file} is in two items.`);
    owners.set(path, item);
  }
}

/** The npm packages and the other items that an item's own files import. */
function needsOf(item: CatalogItem) {
  const packages = new Set<string>();
  const items = new Set<CatalogItem>();
  const registries = new Set<string>();
  for (const file of item.files) {
    const inCore = file.startsWith("core/");
    for (const name of importsOf(file)) {
      if (name.startsWith(".")) {
        const path = name.replace(/^\.\//, inCore ? "core/" : "");
        const owner = owners.get(path);
        if (!owner) throw new Error(`${file} imports ${name}, in no item.`);
        if (owner !== item) items.add(owner);
        continue;
      }
      if (inCore) {
        throw new Error(
          `${file} is core and imports ${name}. Core has no dependencies.`,
        );
      }
      if (REGISTRIES[name]) {
        registries.add(REGISTRIES[name]);
        continue;
      }
      const bare = name
        .split("/")
        .slice(0, name.startsWith("@") ? 2 : 1)
        .join("/");
      if (bare === "react") continue;
      if (!RANGES[bare])
        throw new Error(`${file} imports ${bare}, not in RANGES.`);
      for (const each of [bare, ...(PEERS[bare] ?? [])]) packages.add(each);
    }
  }
  return {
    npm: [...packages].map((name) => `${name}@${RANGES[name]}`),
    items: [...items],
    registries: [...registries],
  };
}

/** An item and everything it needs, each once, what is needed first. */
export function withNeeds(item: CatalogItem): CatalogItem[] {
  const seen = new Set<CatalogItem>();
  const visit = (each: CatalogItem) => {
    if (seen.has(each)) return;
    seen.add(each);
    needsOf(each).items.forEach(visit);
  };
  visit(item);
  return [...seen].reverse();
}

export function buildItem(item: CatalogItem, origin = REGISTRY_ORIGIN) {
  const needs = needsOf(item);
  const built = {
    $schema: "https://ui.shadcn.com/schema/registry-item.json",
    name: item.name,
    type: item.type,
    title: item.title,
    description: item.description,
    ...(item.group ? { categories: [item.group] } : {}),
    dependencies: needs.npm,
    // Full addresses, so an item also installs in a project that has not set
    // up the namespace.
    registryDependencies: [
      ...needs.registries,
      ...needs.items.map(({ name }) => `${origin}/r/${name}.json`),
    ],
    files: item.files.map((file) => ({
      path: sourceOf(file),
      type: file.startsWith("core/") ? "registry:lib" : "registry:component",
      // The project decides where its components live. Below that, every file
      // sits where the relative imports of the others expect it.
      target: `@components/brick/${file}`,
      content: contentOf(file),
    })),
    ...(item.name === "brick-lib" ? { cssVars: STATUS_COLOURS } : {}),
  };
  registryItemSchema.parse(built);
  return built;
}

/** Every file of the registry, by its path under `/r/`. */
export function buildRegistry(origin = REGISTRY_ORIGIN) {
  const items = CATALOG.map((item) => buildItem(item, origin));
  const index = {
    $schema: "https://ui.shadcn.com/schema/registry.json",
    name: "brick",
    homepage: origin,
    // The index lists files without their content, as `shadcn build` does.
    items: items.map(({ $schema: _schema, files, ...item }) => ({
      ...item,
      files: files.map(({ content: _content, ...file }) => file),
    })),
  };
  registrySchema.parse(index);
  return new Map<string, unknown>([
    ["registry.json", index],
    ...items.map((item) => [`${item.name}.json`, item] as const),
  ]);
}
