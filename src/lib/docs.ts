import type { DocPage, Framework } from "./docs-types";

const pages = import.meta.glob<DocPage>("../generated/pages/**/*.json", {
  import: "default",
});
const loaded = new Map<string, DocPage>();
const key = (path: string, framework: Framework) =>
  `../generated/pages/${framework}${path}.json`;

export async function loadPage(
  path: string,
  framework: Framework,
): Promise<DocPage | null> {
  const load = pages[key(path, framework)];
  if (!load) return null;
  const page = await load();
  loaded.set(key(path, framework), page);
  return page;
}

/** A page that has been loaded already, for a render that cannot wait. */
export const loadedPage = (path: string, framework: Framework) =>
  loaded.get(key(path, framework));
