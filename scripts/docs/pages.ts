import { CATALOG, GROUPS, type CatalogItem, type Group } from "../catalog";

/** Guides in the order of the sidebar. Each is content/docs/<name>.md. */
export const GUIDES = ["installation", "requests", "theming", "mcp"];

export type PageSource = {
  path: string;
  /** In `content/`. */
  file: string;
  group: string;
  item: CatalogItem | null;
};

export const COMPONENTS_PATH = "/docs/components";

export const itemsByGroup = (Object.keys(GROUPS) as Group[]).map((group) => ({
  key: group,
  title: GROUPS[group] as string,
  items: CATALOG.filter((item) => item.group === group),
}));

/** Every docs page, in reading order. */
export const PAGES: PageSource[] = [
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
