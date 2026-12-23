// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readOperation, type ApiOperation } from "../../registry/core/api";
import type { ApiCall } from "../../registry/core/api-draft";
import { buildRequest } from "../../registry/core/api-request";
import {
  LANGUAGES,
  languagesOf,
  sampleText,
  sampleTokens,
  type SampleLanguage,
} from "../../registry/core/api-samples";
import { revealHidden, type JsonValue } from "../../registry/core/format";
import { secretName } from "../../registry/core/sample-parts";
import { RUNNERS } from "./run-samples";

/*
 * The samples are run and not read: each one makes its call against something
 * that writes down what it was given, and that has to be the request which
 * `buildRequest` makes.
 */

const parameters = [
  { name: "id", in: "path" },
  { name: "q", in: "query" },
  { name: "tags", in: "query", schema: { type: "array", items: {} } },
  { name: "X-Note", in: "header" },
];
const operationOf = (type: string, more: object = {}) =>
  readOperation(
    {
      servers: [{ url: "https://api.shop.dev" }],
      paths: {
        "/orders/{id}": {
          post: {
            parameters,
            requestBody: { content: { [type]: { schema: {} } } },
            ...more,
          },
        },
      },
    },
    "POST /orders/{id}",
  )!;
const json = operationOf("application/json");

const NONE: ApiCall = { path: {}, query: {}, header: {}, cookie: {} };

const HOSTILE = [
  `it's "quoted" and \\back\\slashed\\`,
  "$(touch /tmp/brick-owned) `id` $HOME ${HOME} !! %s %20",
  "'; rm -rf / #",
  "'\\''",
  "line one\nline two\r\n\ttab",
  '{token} {{x}} f"{1}"',
  "`${process.exit(1)}`",
  "#{exit 1} #$0 #@x {$token} \\(token) \\u0022 \\x22",
  "\"\"\"'''",
  '"#; "## ?> <?php // /* */',
  "</script><img src=x onerror=alert(1)>",
  "a\u202eb\u2028c\u0000d\u200de\u0085f\ufeffg",
  "\u0301tag \u{e0061} and 👩‍👩‍👧 and ünï",
  "one half \ud83d of a pair \udc69",
  "@/etc/passwd",
  "-o/tmp/x",
  "trailing\\",
];

const text = operationOf("text/plain");
const form = operationOf("application/x-www-form-urlencoded");
const PROTO = JSON.parse('{"__proto__":{"a":1},"b":2}') as JsonValue;
const METHODS = ["GET", "HEAD", "PUT", "PATCH", "DELETE", "OPTIONS", "TRACE"];
const HOSTILE_PATH = '/x"; $(touch /tmp/brick-owned)`id`\n{a"b}/#c';

type Case = [says: string, operation: ApiOperation, call: Partial<ApiCall>];
const CASES: Case[] = [
  ...HOSTILE.map((each): Case => [
    `${JSON.stringify(each)} everywhere`,
    json,
    {
      path: { id: each },
      query: { q: each, tags: [each, "b"] },
      header: { "X-Note": each },
      body: { [each]: each, list: [each, { deep: each }] },
    },
  ]),
  // An argument of a command cannot have a zero in it.
  ...HOSTILE.filter((each) => !each.includes("\0")).map((each): Case => [
    `${JSON.stringify(each)} as plain text`,
    text,
    { path: { id: "1" }, body: each },
  ]),
  [
    "a web form",
    form,
    { path: { id: "1" }, body: { a: HOSTILE[0]!, "b&c": ["1", "2"] } },
  ],
  [
    "numbers, true, false, null and empty things",
    json,
    {
      path: { id: 1 },
      body: {
        a: [1.5, -3, 1e21, 1e-7, 0.1, -0.5],
        b: [2147483648, -2147483649, 9007199254740991, 12345678901234567000],
        c: [true, false, null, [], {}, [[]]],
        d: true,
        e: false,
        f: null,
        g: [],
        h: {},
        i: -7,
      },
    },
  ],
  ["a field called __proto__", json, { path: { id: "1" }, body: PROTO }],
  [
    "names that are numbers",
    json,
    { path: { id: "1" }, body: { a: { 0: "x", 1: { 0: "y" } }, b: { 7: 1 } } },
  ],
  ...["text", 5, -5, null, true, [], {}, [1, "a"]].map((body): Case => [
    `${JSON.stringify(body)} as the whole body`,
    json,
    { path: { id: "1" }, body: body as JsonValue },
  ]),
  [
    "a type of its own",
    operationOf("application/vnd.shop+json; v=1"),
    { path: { id: "1" }, body: { a: 1 } },
  ],
  ...METHODS.map((method): Case => [
    `the method ${method}`,
    readOperation(
      {
        servers: [{ url: "https://api.shop.dev" }],
        paths: { "/a": { [method.toLowerCase()]: {} } },
      },
      `${method} /a`,
    )!,
    {},
  ]),
  [
    "a hostile path",
    readOperation(
      {
        servers: [{ url: "https://api.shop.dev" }],
        paths: { [HOSTILE_PATH]: { get: {} } },
      },
      `GET ${HOSTILE_PATH}`,
    )!,
    { path: { 'a"b': '"}' } },
  ],
];

const SIGN_IN = readOperation(
  {
    servers: [{ url: "https://api.shop.dev" }],
    security: [{ key: [], bearer: [], cookie: [] }],
    components: {
      securitySchemes: {
        key: { type: "apiKey", in: "query", name: "key" },
        bearer: { type: "http", scheme: "bearer" },
        cookie: { type: "apiKey", in: "cookie", name: "sid" },
      },
      schemas: {
        User: {
          type: "object",
          properties: { password: { type: "string" } },
        },
      },
    },
    paths: {
      "/sessions/{id}": {
        post: {
          parameters: [{ name: "note", in: "cookie" }],
          requestBody: {
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    password: { type: "string" },
                    all: {
                      type: "array",
                      items: { $ref: "#/components/schemas/User" },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  },
  "POST /sessions/{id}",
)!;
const BESIDE = "{x}{{y}}${z}#{q}{$w}`!!%s";
const SIGNING_IN: ApiCall = {
  ...NONE,
  path: { id: "{1}" },
  // It stands in the same text as the secret.
  cookie: { note: BESIDE },
  body: { password: "hunter2", all: [{ password: "hunter2" }] },
};
const PASSWORD_FORM = readOperation(
  {
    servers: [{ url: "https://api.shop.dev" }],
    paths: {
      "/a": {
        post: {
          requestBody: {
            content: {
              "application/x-www-form-urlencoded": {
                schema: {
                  type: "object",
                  properties: { password: { type: "string" } },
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

const codeOf = (
  language: SampleLanguage,
  operation: ApiOperation,
  call: Partial<ApiCall>,
) => sampleText(sampleTokens(language, operation, { ...NONE, ...call }));

/** Without halves of pairs, which some languages cannot hold. */
const whole = (value: JsonValue): JsonValue =>
  typeof value === "string"
    ? value.replaceAll(/\p{Surrogate}/gu, "\ufffd")
    : typeof value !== "object" || value === null
      ? value
      : Array.isArray(value)
        ? value.map(whole)
        : Object.fromEntries(
            Object.entries(value).map(([name, each]) => [
              whole(name) as string,
              whole(each),
            ]),
          );
const parsed = (body: string | null | undefined, isJson: boolean) =>
  body === null || body === undefined
    ? "no body"
    : whole(isJson ? (JSON.parse(body) as JsonValue) : body);
const inLower = (headers: Record<string, string>) =>
  Object.fromEntries(
    Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value]),
  );
/** What a client adds by itself. */
const ADDED = ["accept", "accept-encoding", "user-agent", "host"];

describe.each(LANGUAGES)("$label", ({ value: language, label: name }) => {
  const { needs, isHere, run } = RUNNERS[language];
  // GitHub has all of them, so there a missing one is a mistake.
  const canRun = Boolean(process.env.CI) || isHere();

  it.skipIf(!canRun)(
    `${name} sends the same request, run with ${needs}`,
    { timeout: 300_000 },
    async () => {
      const sent = await run(
        CASES.map(([, operation, call]) => codeOf(language, operation, call)),
      );
      expect(sent).toHaveLength(CASES.length);
      for (const [index, [says, operation, call]] of CASES.entries()) {
        const { url, method, headers, body } = sent[index]!;
        const built = buildRequest(operation, { ...NONE, ...call });
        const isJson = operation.body?.format === "json";
        expect([says, method, url]).toEqual([says, built.method, built.url]);
        expect([says, parsed(body, isJson)]).toEqual([
          says,
          parsed(built.body, isJson),
        ]);
        const { "content-type": type, ...asked } = inLower(built.headers);
        const { "content-type": sentType = type, ...given } = inLower(headers);
        for (const added of ADDED) delete given[added];
        expect([says, given]).toEqual([says, asked]);
        // C# names the characters, and has its own spaces.
        const plain = (each: string | undefined) =>
          each?.replace("; charset=utf-8", "").replaceAll(" ", "");
        expect([says, plain(sentType)]).toEqual([says, plain(type)]);
      }
    },
  );

  it.skipIf(!canRun)(
    `${name} takes the secrets from their names, run with ${needs}`,
    { timeout: 300_000 },
    async () => {
      const [signIn, web] = await run([
        codeOf(language, SIGN_IN, SIGNING_IN),
        codeOf(language, PASSWORD_FORM, { body: { password: "hunter2" } }),
      ]);
      const headers = inLower(signIn!.headers);
      expect(headers.authorization).toBe("Bearer t0k");
      expect(headers.cookie).toBe(`sid=k3y; note=${BESIDE}`);
      expect(signIn!.url).toBe("https://api.shop.dev/sessions/%7B1%7D?key=k3y");
      expect(parsed(signIn!.body, true)).toEqual({
        password: "pw",
        all: [{ password: "pw" }],
      });
      expect(web!.body).toBe("password=pw");
    },
  );

  it("never holds a secret, and says what is missing in the path", () => {
    const code = codeOf(language, SIGN_IN, { ...SIGNING_IN, path: {} });
    expect(code).not.toContain("hunter2");
    // A text with names in it can need two of each.
    expect(code).toMatch(/shop\.dev\/sessions\/(\{id\}|\{\{id\}\})\?key=/);
  });

  it("marks every field where it is", () => {
    const tokens = sampleTokens(language, json, {
      ...NONE,
      path: { id: "7" },
      query: { q: "find" },
      header: { "X-Note": "hello" },
      body: { a: 1, list: [{ sku: "x" }] },
    });
    const marked = (mark: string) =>
      sampleText(tokens.filter((each) => each.mark === mark));
    expect(marked("id")).toBe("7");
    expect(marked("q")).toBe("q=find");
    expect(marked("X-Note")).toBe("hello");
    expect(marked("a")).toMatch(/a.*1$/);
    expect(marked("list.sku")).toMatch(/sku.*x/);
  });

  it("writes out what nobody can see", () => {
    const code = codeOf(language, json, {
      header: { "X-Note": "a\u0085b" },
      body: { "a\u202e": "b\u{e0061}\u200b" },
    });
    expect(revealHidden(code)).toBe(code);
  });
});

it("a hostile server cannot get out of its quotes", () => {
  const operation = readOperation(
    { servers: [{ url: 'https://h$(id)"`.dev' }], paths: { "/": { get: {} } } },
    "GET /",
  )!;
  for (const { value: language } of LANGUAGES) {
    expect(codeOf(language, operation, {})).toContain(
      '"https://h%24%28id%29%22%60.dev/"',
    );
  }
});

describe("buildRequest", () => {
  const url = (parameter: object, value: JsonValue, path = "/a") => {
    const operation = readOperation(
      {
        servers: [{ url: "https://x.dev" }],
        paths: { [path]: { get: { parameters: [parameter] } } },
      },
      `GET ${path}`,
    )!;
    const { name, in: place } = parameter as { name: string; in: string };
    return buildRequest(operation, {
      path: {},
      query: {},
      header: {},
      cookie: {},
      [place]: { [name]: value },
    }).url;
  };
  const q = { name: "q", in: "query" };
  it("writes lists and objects the way the parameter asks for", () => {
    expect(url(q, ["a", "b"])).toBe("https://x.dev/a?q=a&q=b");
    expect(url({ ...q, explode: false }, ["a,", "b"])).toBe(
      "https://x.dev/a?q=a%2C,b",
    );
    expect(url({ ...q, style: "pipeDelimited" }, ["a", "b"])).toBe(
      "https://x.dev/a?q=a%7Cb",
    );
    expect(url({ ...q, style: "deepObject" }, { a: 1 })).toBe(
      "https://x.dev/a?q%5Ba%5D=1",
    );
    expect(url({ ...q, content: { "application/json": {} } }, { a: 1 })).toBe(
      "https://x.dev/a?q=%7B%22a%22%3A1%7D",
    );
    expect(url(q, "a", "/a?b=1")).toBe("https://x.dev/a?b=1&q=a");
  });

  it("does not leave the server that was named", () => {
    const id = { name: "id", in: "path" };
    expect(url(id, "../admin?x#y", "/a/{id}")).toBe(
      "https://x.dev/a/..%2Fadmin%3Fx%23y",
    );
    const operation = readOperation(
      { paths: { "//evil.example/{id}": { get: {} } } },
      "GET //evil.example/{id}",
    )!;
    const none = { path: {}, query: {}, header: {}, cookie: {} };
    expect(buildRequest(operation, none).url).toBe("/evil.example/{id}");
    expect(buildRequest(operation, none, "javascript:alert(1)").url).toBe(
      "/evil.example/{id}",
    );
  });

  it("does not let a header break out of its line", () => {
    const { headers } = buildRequest(json, {
      path: {},
      query: {},
      header: { "X-Note": "a\r\nX-Evil: 1" },
      cookie: {},
    });
    expect(headers).toEqual({ "X-Note": "a X-Evil: 1" });
  });
});

it("offers the languages that were asked for, in their order", () => {
  const names = (asked?: SampleLanguage[]) =>
    languagesOf(asked).map(({ value }) => value);
  expect(names(["go", "curl", "go"])).toEqual(["go", "curl"]);
  expect(names()).toHaveLength(10);
  expect(names([])).toHaveLength(10);
});

it("makes a variable out of any name", () => {
  expect(secretName("clientSecret", "upper")).toBe("CLIENT_SECRET");
  expect(secretName("api key", "camel")).toBe("apiKey");
  expect(secretName("class", "snake")).toBe("class_secret");
  expect(secretName("2; rm -rf /", "upper")).toBe("THE_2_RM_RF_SECRET");
  expect(secretName("", "camel")).toBe("secret");
});
