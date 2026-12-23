import type { Example } from "../../examples/define";
import type { EffectExample } from "../../examples/effect/define";

const examples = import.meta.glob<Example<object>>(
  ["../../examples/*.tsx", "!**/*-kit.tsx"],
  {
    import: "default",
    // At hand for the first render, which has to match the prerendered page.
    eager: true,
  },
);

export const exampleOf = (item: string) =>
  examples[`../../examples/${item}.tsx`]!;

// Not eager, so nobody downloads Effect who does not look at it.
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
