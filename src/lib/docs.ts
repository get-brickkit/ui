import type { Example } from "../../examples/define";
import data from "../generated/nav.json";
import type { DocNav, DocPage } from "./docs-types";

export const nav: DocNav = data;

const pages = import.meta.glob<DocPage>("../generated/pages/**/*.json", {
  import: "default",
});

export async function loadPage(path: string): Promise<DocPage | null> {
  const load = pages[`../generated/pages${path}.json`];
  return load ? load() : null;
}

const examples = import.meta.glob<Example<object>>("../../examples/*.tsx", {
  import: "default",
  // At hand for the first render, which has to match the prerendered page.
  eager: true,
});

export const exampleOf = (item: string) =>
  examples[`../../examples/${item}.tsx`]!;
