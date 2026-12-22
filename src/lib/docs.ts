import type { DocPage } from "./docs-types";

const pages = import.meta.glob<DocPage>("../generated/pages/**/*.json", {
  import: "default",
});

export async function loadPage(path: string): Promise<DocPage | null> {
  const load = pages[`../generated/pages${path}.json`];
  return load ? load() : null;
}
