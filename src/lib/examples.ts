import type { Example } from "../../examples/define";

const examples = import.meta.glob<Example<object>>("../../examples/*.tsx", {
  import: "default",
  // At hand for the first render, which has to match the prerendered page.
  eager: true,
});

export const exampleOf = (item: string) =>
  examples[`../../examples/${item}.tsx`]!;
