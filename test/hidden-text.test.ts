// @vitest-environment node
import { Effect } from "effect";
import { HtmlServer } from "effect/ui/html";
import { createElement, type FunctionComponent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { Example } from "../examples/define";
import type { EffectExample } from "../examples/effect/define";

// Every state of every item once more, with a character that turns the text
// around in each word that comes from outside. None may reach the page as it is.

const TURN = "\u202e";
const FROM_OUTSIDE =
  /^(error|message|name|title|label|route|handler|service|method|stack|summary|reason|decidedBy|traceId|description|text|note|order|user|sku|trace|address|worker|queue|by|every|file)$/;

function hostile(value: unknown, key = "", own = true): unknown {
  if (typeof value === "string") {
    // The label and the note of a card are yours.
    return FROM_OUTSIDE.test(key) && !(own && /^(label|note)$/.test(key))
      ? `${value}${TURN}`
      : value;
  }
  if (Array.isArray(value))
    return value.map((each) => hostile(each, "", false));
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value).map(([name, each]) => [
      name,
      hostile(each, name, key === "" && own),
    ]),
  );
}

const examples = import.meta.glob<Example<object>>("../examples/*.tsx", {
  import: "default",
  eager: true,
});
const effects = import.meta.glob<EffectExample<object>>(
  ["../examples/effect/*.ts", "!**/define.ts"],
  { import: "default", eager: true },
);

const cases = Object.entries(examples).flatMap(([file, { states, View }]) => {
  const item = file.replace(/^.*\/|\.tsx$/g, "");
  const effect = effects[`../examples/effect/${item}.ts`];
  return states.flatMap((state) => {
    const props = hostile(state.props) as object;
    const name = `${item} ${state.id}`;
    const react = async () =>
      renderToStaticMarkup(
        createElement(View as FunctionComponent<object>, props),
      );
    if (!effect) return [[`${name} (react)`, react] as const];
    const served = async () =>
      (
        await Effect.runPromise(
          HtmlServer.renderToHtml(effect.View, Effect.succeed(props)),
        )
      ).html;
    return [
      [`${name} (react)`, react] as const,
      [`${name} (effect)`, served] as const,
    ];
  });
});

it.each(cases)("%s writes hidden characters out", async (_, draw) => {
  const html = await draw();
  const at = html.indexOf(TURN);
  expect(at < 0 ? "" : html.slice(Math.max(0, at - 80), at)).toBe("");
});
