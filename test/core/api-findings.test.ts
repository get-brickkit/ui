// @vitest-environment happy-dom
import { Effect } from "effect";
import { HtmlServer } from "effect/ui/html";
import { afterEach, describe, expect, it, vi } from "vitest";
import { samplesOf } from "../../scripts/docs/samples";
import { readOperation, readSchema } from "../../registry/core/api";
import {
  readDraft,
  startDraft,
  writeByHand,
  type ApiCall,
} from "../../registry/core/api-draft";
import { statusWords } from "../../registry/core/api-response";
import {
  LANGUAGES,
  sampleText,
  sampleTokens,
  type SampleLanguage,
} from "../../registry/core/api-samples";
import { onShortcut } from "../../registry/core/kbd";
import { requestFeed } from "../../registry/core/requests-example";
import { schemaFacts } from "../../registry/core/schema-rows";
import { RequestsScreen } from "../../registry/effect/requests-screen";

const NOTHING: ApiCall = { path: {}, query: {}, header: {}, cookie: {} };

describe("a body that can be left out", () => {
  const operation = readOperation(
    {
      paths: {
        "/a": {
          post: {
            parameters: [{ name: "id", in: "query", required: true }],
            requestBody: {
              content: {
                "application/json": {
                  schema: {
                    type: "object",
                    required: ["name"],
                    properties: { name: { type: "string" } },
                  },
                },
              },
            },
          },
        },
      },
    },
    "POST /a",
  )!;
  const draft = startDraft(operation);

  it("has no mistakes of its own when something else has one", () => {
    const { call, errors } = readDraft(operation, draft);
    expect([...errors.keys()]).toEqual(['["query","id"]']);
    expect(call).not.toHaveProperty("body");
  });

  it("stays left out when somebody goes on by hand", () => {
    const byHand = writeByHand(operation, draft);
    expect(byHand.json).toBe("");
    expect(readDraft(operation, byHand).call).not.toHaveProperty("body");
  });
});

it("does not guess what a status outside of the known ones means", () => {
  expect([42, 5000, 99, 600].map(statusWords)).toEqual(
    Array.from({ length: 4 }, () => "Unknown status"),
  );
  expect([299, 418, 599].map(statusWords)).toEqual([
    "Succeeded",
    "Client error",
    "Server error",
  ]);
});

it("keeps the fields beside the only alternative", () => {
  const schema = readSchema(
    { components: { schemas: { A: { required: ["a"] } } } },
    {
      type: "object",
      properties: { a: { type: "string" } },
      anyOf: [{ $ref: "#/components/schemas/A" }, { type: "null" }],
    },
  );
  expect(schema).toMatchObject({
    type: "object",
    nullable: true,
    fields: [{ name: "a", required: true }],
  });
});

it("does not show the default of a secret", () => {
  const facts = schemaFacts(
    readSchema({}, { type: "string", format: "password", default: "hunter2" }),
  );
  expect(facts.join()).not.toContain("hunter2");
});

describe("a sample", () => {
  const operation = readOperation(
    {
      servers: [{ url: "https://x.dev" }],
      security: [{ session: [] }],
      components: {
        securitySchemes: {
          session: { type: "apiKey", in: "cookie", name: "sid" },
        },
      },
      paths: {
        "/a": { get: { parameters: [{ name: "seen", in: "cookie" }] } },
      },
    },
    "GET /a",
  )!;
  const codeOf = (language: SampleLanguage) =>
    sampleText(
      sampleTokens(language, operation, {
        ...NOTHING,
        cookie: { seen: "yes!" },
      }),
    );

  it.each(LANGUAGES.map(({ value }) => value))(
    "sends the secret cookie beside the others, in %s",
    (language) => {
      const code = codeOf(language);
      expect(code.match(/Cookie/g)).toHaveLength(1);
      expect(code).toMatch(/sid=.*; seen=yes/s);
    },
  );

  it("keeps bash from looking for an old command", () => {
    expect(codeOf("curl")).toContain(`yes"'!'""`);
  });
});

it("sends the form that somebody is in", () => {
  const [first, second] = [0, 1].map(() => {
    const form = document.createElement("form");
    form.checkVisibility = () => true;
    const input = form.appendChild(document.createElement("input"));
    document.body.append(form);
    const run = vi.fn();
    onShortcut(form, "send", run);
    return { input, run };
  }) as [
    { input: HTMLInputElement; run: ReturnType<typeof vi.fn> },
    { input: HTMLInputElement; run: ReturnType<typeof vi.fn> },
  ];
  second.input.dispatchEvent(
    new KeyboardEvent("keydown", {
      key: "Enter",
      metaKey: true,
      bubbles: true,
      cancelable: true,
      composed: true,
    }),
  );
  expect(first.run).not.toHaveBeenCalled();
  expect(second.run).toHaveBeenCalledOnce();
});

describe("a paused Effect screen", () => {
  afterEach(() => vi.useRealTimers());
  it("starts with what there is now", async () => {
    const draw = (paused: boolean) =>
      Effect.runPromise(
        HtmlServer.renderToHtml(RequestsScreen, Effect.succeed({ paused })),
      ).then(({ html }) => html);
    const before = await draw(true);
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    const stop = requestFeed.subscribe(() => {});
    vi.advanceTimersByTime(60_000);
    stop();
    expect(await draw(true)).not.toBe(before);
    expect(await draw(false)).not.toBe(await draw(true));
  });
});

it("shows the code for the state that is chosen", async () => {
  for (const framework of ["react", "effect"] as const) {
    const samples = await samplesOf("endpoint-list", framework);
    expect(samples.get("open")).toContain("readEndpoints(openapi)");
    for (const id of ["old", "empty", "loading", "error"]) {
      expect(samples.get(id), id).not.toContain("openapi");
    }
    expect(samples.get("old")).toContain("/v1/orders");
  }
});
