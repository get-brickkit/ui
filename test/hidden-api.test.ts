// @vitest-environment node
import { Effect } from "effect";
import { HtmlServer } from "effect/ui/html";
import { createElement, type FunctionComponent } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { GROUPS, operationOf } from "../examples/api";
import type { Example } from "../examples/define";
import type { EffectExample } from "../examples/effect/define";
import { readEndpoints, readOperation } from "../registry/core/api";
import { readDraft, startDraft } from "../registry/core/api-draft";
import { apiDocument } from "../registry/core/api-example";
import { LANGUAGES } from "../registry/core/api-samples";

// `hidden-text.test.ts` knows the words of the other items. Here every text of
// a whole document and of an answer has a character that turns it around.

const TURN = "\u202e";
/** What the specification gives a meaning, and would not be read otherwise. */
const FIXED =
  /^(type|in|scheme|format|\$ref|openapi|url|minimum|maximum|minLength|maxLength)$/;

function turned(value: unknown, key = ""): unknown {
  if (typeof value === "string") {
    return FIXED.test(key) ? value : `${value}${TURN}`;
  }
  if (Array.isArray(value)) return value.map((each) => turned(each, key));
  if (typeof value !== "object" || value === null) return value;
  return Object.fromEntries(
    Object.entries(value).map(([name, each]) => [
      // The fields of a schema have names of their own.
      key === "properties" ? `${name}${TURN}` : name,
      turned(each, name),
    ]),
  );
}

const document = turned(apiDocument);
const operation = readOperation(
  document,
  readEndpoints(document)[0]!.endpoints[0]!.id,
)!;
const draft = startDraft(operation);
const { call } = readDraft(operation, draft);

const PROPS: Record<string, object[]> = {
  "endpoint-list": [{ groups: readEndpoints(document) }],
  "request-form": [
    { operation, first: draft },
    { operation, first: { ...draft, json: "{}" } },
  ],
  "code-samples": LANGUAGES.map(({ value: defaultLanguage }) => ({
    operation,
    call,
    defaultLanguage,
  })),
  "response-viewer": [
    {
      response: {
        status: 200,
        headers: [[`x${TURN}`, `y${TURN}`]],
        body: JSON.stringify({ [`a${TURN}`]: `b${TURN}`, c: [`d${TURN}`] }),
        durationMs: 1,
      },
    },
    { response: { status: 200, body: `text${TURN}`, durationMs: 1 } },
  ],
  "schema-viewer": [{ schema: operation.body!.schema }],
};

const examples = import.meta.glob<Example<object>>("../examples/*.tsx", {
  import: "default",
  eager: true,
});
const effects = import.meta.glob<EffectExample<object>>(
  ["../examples/effect/*.ts", "!**/define.ts"],
  { import: "default", eager: true },
);

it("the document is still read as one", () => {
  expect(
    operation.parameters.length + operation.body!.schema.fields!.length,
  ).toBe(operationOf(GROUPS[0]!.endpoints[0]!.id).body!.schema.fields!.length);
  expect(JSON.stringify(call)).toContain(TURN);
});

it.each(
  Object.entries(PROPS).flatMap(([item, all]) =>
    all.map((props, index) => [`${item} ${index}`, item, props] as const),
  ),
)("%s writes every hidden character out", async (_, item, props) => {
  const { View } = examples[`../examples/${item}.tsx`]!;
  const effect = effects[`../examples/effect/${item}.ts`]!;
  const { html } = await Effect.runPromise(
    HtmlServer.renderToHtml(effect.View, Effect.succeed(props)),
  );
  const react = renderToStaticMarkup(
    createElement(View as FunctionComponent<object>, props),
  );
  for (const drawn of [react, html]) {
    // An input holds what somebody types, and changing that would send another value.
    const shown = drawn
      .replaceAll(/ value="[^"]*"/g, "")
      .replaceAll(/<textarea[^>]*>[^<]*<\/textarea>/g, "");
    const at = shown.indexOf(TURN);
    expect(at < 0 ? "" : shown.slice(Math.max(0, at - 90), at)).toBe("");
    expect(shown).toMatch(/\\u\{?202e/);
  }
});
