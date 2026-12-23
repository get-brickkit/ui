import { use } from "react";
import type { Example } from "../../examples/define";
import type { EffectExample } from "../../examples/effect/define";
import type { DocPage } from "./docs-types";

const examples = import.meta.glob<Example<object>>("../../examples/*.tsx", {
  import: "default",
});
const loading = new Map<string, Promise<Example<object>>>();

/** Loads one example, so a page has only the ones that it shows. */
export function loadExample(item: string): Promise<Example<object>> {
  let example = loading.get(item);
  if (!example) {
    const asked = examples[`../../examples/${item}.tsx`]!();
    asked.then(
      // React looks for these, and draws at once what is here already.
      (value) => Object.assign(asked, { status: "fulfilled", value }),
      // Another try asks for it again.
      () => loading.delete(item),
    );
    loading.set(item, (example = asked));
  }
  return example;
}
/** An example of the page. The page has loaded it, or waits for it here. */
export const useExample = (item: string) => use(loadExample(item));

/** Loads what a page shows before it is drawn, on the server too. */
export const loadExamplesOf = ({ blocks, item }: DocPage) =>
  Promise.all(
    [
      ...(item ? [item] : []),
      ...blocks.flatMap((block) =>
        block.type === "gallery" ? block.items.map(({ name }) => name) : [],
      ),
    ].map(loadExample),
  );
/** The same for the page that the server has drawn, before React takes it over. */
export const loadExamplesHere = () =>
  Promise.all(
    [...document.querySelectorAll<HTMLElement>("[data-example]")].map((each) =>
      loadExample(each.dataset.example!),
    ),
  );

// Nobody downloads Effect who does not look at it.
const effects = import.meta.glob<EffectExample<object>>(
  ["../../examples/effect/*.ts", "!**/define.ts"],
  { import: "default" },
);
const loaded = new Map<string, EffectExample<object>>();

export const loadedEffect = (item: string) => loaded.get(item);
export async function loadEffect(item: string) {
  const example = await effects[`../../examples/effect/${item}.ts`]!();
  loaded.set(item, example);
  return example;
}
