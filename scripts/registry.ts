import { readFileSync } from "node:fs";
import { join } from "node:path";
import { registryItemSchema, registrySchema } from "shadcn/schema";
import { REGISTRY_ORIGIN } from "../registry/origin";
import {
  CATALOG,
  DITHER_TOKENS,
  FRAMEWORKS,
  NEEDS_DITHER_TOKENS,
  PEERS,
  RANGES,
  REGISTRIES,
  STATUS_COLOURS,
  type CatalogItem,
  type Framework,
} from "./catalog";

export const ROOT = join(import.meta.dirname, "..");

/** What the catalog of a framework is called, and where it is under `/r/`. */
export const NAMESPACE: Record<Framework, string> = {
  react: "@brick",
  effect: "@brick-effect",
};
const FOLDER: Record<Framework, string> = { react: "", effect: "effect/" };
export const registryUrl = (framework: Framework, origin = REGISTRY_ORIGIN) =>
  `${origin}/r/${FOLDER[framework]}{name}.json`;

/** The items a framework has, published or not. */
export const catalogOf = (framework: Framework) =>
  CATALOG.filter((item) => item[framework]);

/** The files of an item as they are installed, the shared ones in `core/`. */
export const filesOf = (item: CatalogItem, framework: Framework) => [
  ...item[framework]!,
  ...(item.core ?? []).map((file) => `core/${file}`),
];

const sourceOf = (file: string, framework: Framework) =>
  `registry/${file.startsWith("core/") ? "" : `${framework}/`}${file}`;

const contentOf = (file: string, framework: Framework) =>
  readFileSync(join(ROOT, sourceOf(file, framework)), "utf8").replaceAll(
    /(from |import )"\.\.\/core\//g,
    // Installed, `core` is beside the components and not above them.
    '$1"./core/',
  );

const importsOf = (file: string, framework: Framework) =>
  // The end of the line leaves out an import that is inside a text.
  [...contentOf(file, framework).matchAll(/(?:from|import) "([^"]+)";$/gm)].map(
    (match) => match[1]!,
  );

/** Which item each file is in, by its path without the extension. */
function ownersIn(framework: Framework) {
  const owners = new Map<string, CatalogItem>();
  for (const item of catalogOf(framework)) {
    for (const file of filesOf(item, framework)) {
      const path = file.replace(/\.tsx?$/, "");
      if (owners.has(path)) throw new Error(`${file} is in two items.`);
      owners.set(path, item);
    }
  }
  return owners;
}
const OWNERS = { react: ownersIn("react"), effect: ownersIn("effect") };

/** The npm packages and the other items that an item's own files import. */
function needsOf(item: CatalogItem, framework: Framework) {
  const packages = new Set<string>();
  const items = new Set<CatalogItem>();
  const registries = new Set<string>();
  const ranges = RANGES[framework];
  for (const file of filesOf(item, framework)) {
    const inCore = file.startsWith("core/");
    for (const name of importsOf(file, framework)) {
      if (name.startsWith(".")) {
        const path = name.replace(/^\.\//, inCore ? "core/" : "");
        const owner = OWNERS[framework].get(path);
        if (!owner) {
          throw new Error(
            `${file} imports ${name}, in no item for ${framework}.`,
          );
        }
        if (owner !== item) items.add(owner);
        continue;
      }
      if (inCore) {
        throw new Error(
          `${file} is core and imports ${name}. Core has no dependencies.`,
        );
      }
      if (framework === "react" && REGISTRIES[name]) {
        registries.add(REGISTRIES[name]);
        continue;
      }
      const bare = name
        .split("/")
        .slice(0, name.startsWith("@") ? 2 : 1)
        .join("/");
      if (framework === "react" && bare === "react") continue;
      if (!ranges[bare]) {
        throw new Error(`${file} imports ${bare}, not in RANGES.${framework}.`);
      }
      for (const each of [bare, ...(PEERS[bare] ?? [])]) packages.add(each);
    }
  }
  return {
    npm: [...packages].map((name) => `${name}@${ranges[name]}`),
    items: [...items],
    registries: [...registries],
  };
}

/** An item and everything it needs, each once, what is needed first. */
export function withNeeds(
  item: CatalogItem,
  framework: Framework,
): CatalogItem[] {
  const seen = new Set<CatalogItem>();
  const visit = (each: CatalogItem) => {
    if (seen.has(each)) return;
    needsOf(each, framework).items.forEach(visit);
    seen.add(each);
  };
  visit(item);
  return [...seen];
}

/**
 * The items a framework serves: the ones with a page, and the parts they need.
 * The others are not ready, so nobody can install them yet.
 */
export function publishedIn(framework: Framework): CatalogItem[] {
  const items = catalogOf(framework);
  const served = new Set(
    items
      .filter((item) => item.group || item.kit)
      .flatMap((item) => withNeeds(item, framework)),
  );
  return items.filter((item) => served.has(item));
}

export function buildItem(
  item: CatalogItem,
  framework: Framework,
  origin = REGISTRY_ORIGIN,
) {
  const needs = needsOf(item, framework);
  const built = {
    $schema: "https://ui.shadcn.com/schema/registry-item.json",
    name: item.name,
    type: item.type,
    title: item.kit ? `${item.title} kit` : item.title,
    description: item.description,
    ...(item.group || item.kit ? { categories: [item.group ?? "kits"] } : {}),
    dependencies: needs.npm,
    // Full addresses, so an item also installs in a project that has not set
    // up the namespace.
    registryDependencies: [
      ...needs.registries,
      ...needs.items.map(({ name }) =>
        registryUrl(framework, origin).replace("{name}", name),
      ),
    ],
    files: filesOf(item, framework).map((file) => ({
      path: sourceOf(file, framework),
      type: file.startsWith("core/") ? "registry:lib" : "registry:component",
      // The project decides where its components live. Below that, every file
      // sits where the relative imports of the others expect it.
      target: `@components/brick/${file}`,
      content: contentOf(file, framework),
    })),
    ...(item.name === "brick-lib" ? { cssVars: STATUS_COLOURS } : {}),
    ...(NEEDS_DITHER_TOKENS.includes(item.name) ? DITHER_TOKENS : {}),
  };
  registryItemSchema.parse(built);
  return built;
}

/** Every file that is served of both catalogs, by its path under `/r/`. */
export function buildRegistry(origin = REGISTRY_ORIGIN) {
  return new Map<string, unknown>(
    FRAMEWORKS.flatMap((framework) => {
      const items = publishedIn(framework).map((item) =>
        buildItem(item, framework, origin),
      );
      const index = {
        $schema: "https://ui.shadcn.com/schema/registry.json",
        name: NAMESPACE[framework].slice(1),
        homepage: origin,
        // The index lists files without their content, as `shadcn build` does.
        items: items.map(({ $schema: _schema, files, ...item }) => ({
          ...item,
          files: files.map(({ content: _content, ...file }) => file),
        })),
      };
      registrySchema.parse(index);
      return [
        [`${FOLDER[framework]}registry.json`, index] as const,
        ...items.map(
          (item) => [`${FOLDER[framework]}${item.name}.json`, item] as const,
        ),
      ];
    }),
  );
}
