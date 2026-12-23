import { CATALOG, GROUPS, type CatalogItem, type Group } from "../catalog";

/** Guides in the order of the sidebar. Each is content/docs/<name>.md. */
export const GUIDES = ["installation", "requests", "theming", "mcp"];

export type PageSource = {
  path: string;
  /** In `content/`. */
  file: string;
  group: string;
  item: CatalogItem | null;
  /** The kits are beside the docs, without their sidebar. */
  part: "docs" | "kits";
};

export const COMPONENTS_PATH = "/docs/components";

export const itemsByGroup = (Object.keys(GROUPS) as Group[]).map((group) => ({
  key: group,
  title: GROUPS[group] as string,
  items: CATALOG.filter((item) => item.group === group),
}));

export const KITS_PATH = "/kits";
export const KITS = CATALOG.filter((item) => item.kit);

const DOCS: Array<Omit<PageSource, "part">> = [
  ...GUIDES.map((name) => ({
    path: `/docs/${name}`,
    file: `docs/${name}.md`,
    group: "Guides",
    item: null,
  })),
  // The gallery, once there is something in it.
  ...(CATALOG.some((item) => item.group)
    ? [
        {
          path: COMPONENTS_PATH,
          file: "docs/components.md",
          group: "Components",
          item: null,
        },
      ]
    : []),
  ...itemsByGroup.flatMap(({ title, items }) =>
    items.map((item) => ({
      path: `${COMPONENTS_PATH}/${item.name}`,
      file: `components/${item.name}.md`,
      group: title,
      item,
    })),
  ),
];

/** Every page made from Markdown, in reading order. */
export const PAGES: PageSource[] = [
  ...DOCS.map((page) => ({ ...page, part: "docs" as const })),
  ...[null, ...KITS].map((item) => ({
    path: item ? `${KITS_PATH}/${item.kit}` : KITS_PATH,
    file: item ? `kits/${item.kit}.md` : "kits.md",
    group: "Kits",
    item,
    part: "kits" as const,
  })),
];
