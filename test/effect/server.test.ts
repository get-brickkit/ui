// @vitest-environment node
import { Effect } from "effect";
import { HtmlServer } from "effect/ui/html";
import { expect, it } from "vitest";
import type { Example } from "../../examples/define";
import type { EffectExample } from "../../examples/effect/define";

// `scripts/check-items.ts` lets the browser take this HTML over.

const effects = import.meta.glob<EffectExample<object>>(
  ["../../examples/effect/*.ts", "!**/define.ts"],
  { import: "default", eager: true },
);
const examples = import.meta.glob<Example<object>>("../../examples/*.tsx", {
  import: "default",
  eager: true,
});

const cases = Object.entries(effects).flatMap(([file, { View }]) => {
  const item = file.replace(/^.*\/|\.ts$/g, "");
  return examples[`../../examples/${item}.tsx`]!.states.map(
    (state) => [`${item} ${state.id}`, View, state] as const,
  );
});

it.each(cases)("%s is drawn on a server", async (_, View, { props, shows }) => {
  const { html, failures } = await Effect.runPromise(
    HtmlServer.renderToHtml(View, Effect.succeed(props)),
  );
  expect(failures).toEqual([]);
  const words = html
    .replaceAll(/<[^>]*>/g, "")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&")
    .replaceAll(/\s+/g, " ");
  // The times wait for the reader's clock, so "held" does too.
  for (const each of shows.filter((text) => text !== "held")) {
    expect(words).toContain(each);
  }
  expect(words).not.toMatch(/\d\d:\d\d:\d\d/);
});
