// @vitest-environment node
import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Schema } from "effect";
import { Value } from "typebox/value";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { WORST_API } from "../../examples/worst-api";
import {
  readEndpoints,
  readOperation,
  readSchema,
  type ApiOperation,
  type ApiSchema,
} from "../../registry/core/api";
import { apiDocument } from "../../registry/core/api-example";
import {
  inputTypes,
  namedTypes,
  outputTypes,
  TYPE_KINDS,
  typeName,
  typesText,
  type NamedSchema,
  type TypeKind,
} from "../../registry/core/api-types";

/*
 * The code is compiled and run, and not read: TypeScript says whether every
 * library has the type of the plain one, and the libraries have to take and
 * refuse the same values.
 */

const EVIL = [
  '*/ globalThis.owned = 1; /* "; globalThis.owned = 1; "',
  "`${(globalThis.owned = 1)}` \\",
  "'); globalThis.owned = 1; ('",
  "one\n*/ globalThis.owned = 1; //\r\u2028two\u0000\u202e",
  "@ts-nocheck @ts-ignore @jsxImportSource evil",
  "half \ud83d */",
  "/",
  "*",
  "</script>",
];

const text = { type: "string" };
type Case = { schema: object; good: unknown[]; bad: unknown[] };
const object = (properties: object, required: string[] = [], more = {}) => ({
  type: "object",
  properties,
  required,
  ...more,
});

const CASES: Record<string, Case> = {
  required: {
    schema: object({ a: text, b: { type: "number" } }, ["a"]),
    good: [{ a: "x" }, { a: "x", b: 1.5 }, { a: "", more: 1 }],
    bad: [{}, { a: 1 }, { a: "x", b: "1" }, { a: null }, null, [], "x"],
  },
  nullable: {
    schema: object(
      {
        old: { type: "string", nullable: true },
        new: { type: ["string", "null"] },
        any: { anyOf: [{ type: "integer" }, { type: "null" }] },
        none: { enum: [null] },
      },
      ["old"],
    ),
    good: [{ old: null }, { old: "x", new: null, any: null, none: null }],
    bad: [{}, { old: 1 }, { old: "x", any: "1" }, { old: "x", none: 1 }],
  },
  choices: {
    schema: object({
      words: { enum: ["a", 'say "hi"', "", ...EVIL] },
      one: { const: "only" },
      mixed: { enum: ["a", 1, -2.5, true, null] },
      number: { const: 7 },
      never: { enum: [] },
      deep: { enum: [{ a: 1 }, "b"] },
    }),
    good: [
      { words: 'say "hi"', one: "only", mixed: 1, number: 7 },
      { mixed: null },
      { mixed: -2.5 },
      { mixed: true, words: "" },
      ...EVIL.map((words) => ({ words })),
      { deep: { a: 1 } },
    ],
    bad: [
      { words: "b" },
      { one: "other" },
      { mixed: false },
      { mixed: "1" },
      { number: 8 },
      { never: 1 },
      { words: null },
    ],
  },
  numbers: {
    schema: object({
      whole: { type: "integer", minimum: 1, maximum: 10 },
      open: { type: "number", exclusiveMinimum: 0, exclusiveMaximum: 1 },
      cents: { type: "number", multipleOf: 0.01 },
      odd: { type: "number", multipleOf: 0, minimum: -1e21 },
    }),
    good: [
      { whole: 1, open: 0.5, cents: 19.99 },
      { whole: 10, cents: 0.07 },
      { odd: -1e21 },
    ],
    bad: [
      { whole: 0 },
      { whole: 11 },
      { whole: 1.5 },
      { open: 0 },
      { open: 1 },
      { cents: 0.005 },
      { odd: -1e22 },
      { whole: "1" },
    ],
  },
  texts: {
    schema: object({
      short: { type: "string", minLength: 2, maxLength: 3 },
      long: { type: "string", minLength: 2 },
      never: { type: "string", minLength: 3, maxLength: 1 },
      odd: { type: "string", minLength: -1, maxLength: 1.5 },
      letters: { type: "string", pattern: "^\\p{L}+/$" },
      loose: { type: "string", pattern: "^[\\w-.]+$" },
      other: { type: "string", pattern: "(?P<name>a)" },
      hidden: { type: "string", pattern: '^\u202e"`\n$' },
      mail: { type: "string", format: "email" },
    }),
    good: [
      { short: "ab", long: "a\nb" },
      // An emoji is one character, as the document counts.
      { short: "👩👩👩", long: "👩👩" },
      { odd: "anything" },
      { letters: "é/", loose: "a-.b", other: "b", hidden: '\u202e"`\n' },
      { mail: "not one" },
    ],
    bad: [
      { short: "a" },
      { short: "abcd" },
      { short: "👩" },
      { long: "👩" },
      { never: "ab" },
      { never: "abc" },
      { letters: "1/" },
      { loose: "a b" },
      { hidden: '"`\n' },
    ],
  },
  lists: {
    schema: object({
      few: { type: "array", items: text, minItems: 1, maxItems: 2 },
      any: { type: "array" },
      choice: { type: "array", items: { enum: ["a", "b"] } },
      deep: {
        type: "array",
        items: { type: "array", items: object({ a: text }, ["a"]) },
      },
    }),
    good: [
      { few: ["a"], any: [1, "a", null], choice: ["a", "b", "a"], deep: [] },
      { deep: [[], [{ a: "x" }]] },
    ],
    bad: [
      { few: [] },
      { few: ["a", "b", "c"] },
      { few: [1] },
      { few: { 0: "a" } },
      { choice: ["c"] },
      { deep: [[{}]] },
    ],
  },
  others: {
    schema: object({
      map: { type: "object", additionalProperties: { type: "integer" } },
      any: { type: "object" },
      open: object({ a: text }, ["a"], { additionalProperties: true }),
      typed: object({ a: text }, [], {
        additionalProperties: { type: "integer" },
      }),
      closed: object({ a: text }, [], { additionalProperties: false }),
    }),
    good: [
      { map: {}, any: {}, open: { a: "x", b: 1 }, typed: { a: "x", b: 1 } },
      { map: { a: 1, "b c": 2 }, any: { a: { b: [] } } },
    ],
    bad: [
      { map: { a: "x" } },
      { map: [] },
      { any: [] },
      { any: null },
      { open: {} },
      { open: { a: 1 } },
      { typed: { a: 1 } },
      { closed: { a: 1 } },
    ],
  },
  alternatives: {
    schema: object(
      {
        paid: {
          oneOf: [
            object({ last4: text }, ["last4"]),
            object({ iban: text }, ["iban"]),
            { type: "null" },
          ],
        },
        many: {
          type: "array",
          items: { anyOf: [text, { type: "integer" }, { enum: [true] }] },
        },
      },
      ["paid"],
    ),
    good: [{ paid: { last4: "1" } }, { paid: null, many: ["a", 1, true] }],
    bad: [{}, { paid: {} }, { paid: { iban: 1 } }, { paid: null, many: [1.5] }],
  },
  names: {
    schema: object(
      Object.fromEntries([
        ...EVIL.map((name) => [name, { ...text, description: name }]),
        ["a-b", text],
        ["1", text],
        ["", text],
        ["class", text],
        ["new", text],
        ["get", text],
        ["readonly", text],
        ["$ok_1", text],
        ["größe", text],
        ["__proto__", { type: "integer" }],
      ]),
      ["a-b", EVIL[0]!],
    ),
    good: [
      { "a-b": "x", [EVIL[0]!]: "x" },
      { "a-b": "x", [EVIL[0]!]: "x", class: "x", 1: "x", "": "x", größe: "x" },
    ],
    bad: [
      {},
      { "a-b": "x" },
      ...EVIL.map((name) => ({ "a-b": "x", [EVIL[0]!]: "x", [name]: 1 })),
      { "a-b": "x", [EVIL[0]!]: "x", readonly: 1 },
    ],
  },
  comments: {
    schema: object(
      Object.fromEntries(
        EVIL.map((each, index) => [
          `f${index}`,
          { ...text, description: each, format: each, deprecated: true },
        ]),
      ),
      [],
      { description: EVIL.join("\n"), title: EVIL.join("") },
    ),
    good: [{}, { f0: "x" }],
    bad: [{ f0: 1 }],
  },
  onlyProto: {
    schema: { type: "object", properties: JSON.parse('{"__proto__":{}}') },
    good: [{}, { a: 1 }],
    bad: [[], null],
  },
  value: { schema: { enum: ["a", "b"] }, good: ["a"], bad: ["c", null, {}] },
  list: {
    schema: { type: "array", items: text },
    good: [[], ["a"]],
    bad: [[1], "a"],
  },
  anything: { schema: {}, good: [1, null, "x", {}], bad: [] },
};

const LOOP = readSchema(apiDocument, { $ref: "#/components/schemas/Order" });
const ORDER = {
  id: "ord_1",
  status: "paid",
  customerId: "c",
  items: [{ sku: "a", quantity: 1, price: 2 }],
  currency: "EUR",
  total: 2,
};

const folder = join(import.meta.dirname, "../../dist/test-types");
type Entry = { id: string; types: readonly NamedSchema[] };
const OPERATIONS = readEndpoints(apiDocument)
  .flatMap(({ endpoints }) => endpoints)
  .map(({ id }) => readOperation(apiDocument, id)!);
const { operation: worst } = WORST_API["request-form"]!["long names"] as {
  operation: ApiOperation;
};

const ENTRIES: Entry[] = [
  ...Object.entries(CASES).map(([id, { schema }]) => ({
    id,
    types: namedTypes(readSchema({}, schema), "Value"),
  })),
  { id: "loop", types: namedTypes(LOOP, "Value") },
  ...[...OPERATIONS, worst].flatMap((operation, index) => [
    { id: `input${index}`, types: inputTypes(operation) },
    { id: `output${index}`, types: outputTypes(operation) },
  ]),
  // Every hostile text as the name of a type, all of them in one file.
  {
    id: "evil",
    types: [...EVIL, "Schema", "Static", "Type", "z", "string", "class"].map(
      (name): NamedSchema => ({ name, schema: { type: "string" } }),
    ),
  },
].filter(({ types }) => types.length > 0);

const tsc = (config: string) => {
  const done = spawnSync("bunx", ["tsc", "-p", join(folder, config)], {
    encoding: "utf8",
  });
  return done.stdout + done.stderr;
};
const exportsOf = (code: string) =>
  [...code.matchAll(/^export type (\S+) =/gm)].map(([, name]) => name!);

beforeAll(() => {
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  const same: string[] = [];
  for (const { id, types } of ENTRIES) {
    for (const { value: kind } of TYPE_KINDS) {
      const code = typesText(types, kind);
      writeFileSync(join(folder, `${id}-${kind}.ts`), code);
      same.push(`import type * as ${id}_${kind} from "./${id}-${kind}";`);
    }
    for (const name of exportsOf(typesText(types, "typescript"))) {
      for (const kind of ["zod", "effect", "typebox"]) {
        same.push(
          `export const ${id}_${kind}_${name}: Same<${id}_typescript.${name}, ${id}_${kind}.${name}> = true;`,
        );
      }
    }
  }
  // Effect's types are read-only, and nothing else about them differs.
  writeFileSync(
    join(folder, "same.ts"),
    `${same.join("\n")}
type Flat<T> = T extends readonly (infer Item)[]
  ? Array<Flat<Item>>
  : T extends object ? { -readonly [K in keyof T]: Flat<T[K]> } : T;
type Same<A, B> =
  (<T>() => T extends Flat<A> ? 1 : 2) extends <T>() => T extends Flat<B> ? 1 : 2
    ? true : false;
`,
  );
  writeFileSync(
    join(folder, "strict.json"),
    JSON.stringify({
      extends: "../../tsconfig.json",
      include: ["*.ts"],
      exclude: ["same.ts"],
    }),
  );
  writeFileSync(
    join(folder, "same.json"),
    JSON.stringify({
      extends: "../../tsconfig.json",
      // The libraries differ in whether a missing value can be written out.
      compilerOptions: { exactOptionalPropertyTypes: false },
      include: ["same.ts"],
    }),
  );
});
afterAll(() => rmSync(folder, { recursive: true, force: true }));

it("compiles, as strict as this project", { timeout: 120_000 }, () => {
  expect(tsc("strict.json")).toBe("");
});

it("is the same type in every library", { timeout: 120_000 }, () => {
  expect(tsc("same.json")).toBe("");
});

type Check = (value: unknown) => boolean;
async function checksOf(id: string): Promise<Array<[TypeKind, Check]>> {
  const load = async (kind: TypeKind) =>
    (await import(/* @vite-ignore */ join(folder, `${id}-${kind}.ts`))) as {
      Value: any;
    };
  const zod = (await load("zod")).Value;
  const effect = (await load("effect")).Value;
  const typebox = (await load("typebox")).Value;
  return [
    ["zod", (value) => zod.safeParse(value).success],
    ["effect", Schema.is(effect) as Check],
    ["typebox", (value) => Value.Check(typebox, value)],
  ];
}

describe("the libraries take and refuse the same values", () => {
  it.each(Object.entries(CASES))("%s", async (id, { good, bad }) => {
    for (const [kind, check] of await checksOf(id)) {
      const says = (values: unknown[], expected: boolean) =>
        values
          .filter((value) => check(value) !== expected)
          .map((value) => `${kind} ${JSON.stringify(value)}`);
      expect(says(good, true)).toEqual([]);
      expect(says(bad, false)).toEqual([]);
    }
  });

  it("a schema that contains itself", async () => {
    for (const [kind, check] of await checksOf("loop")) {
      expect([kind, check(ORDER)]).toEqual([kind, true]);
      expect([kind, check({ ...ORDER, replaces: 1 })]).toEqual([kind, true]);
      expect([kind, check({ ...ORDER, id: "x" })]).toEqual([kind, false]);
    }
  });

  it("runs nothing that the document says", async () => {
    for (const { id } of ENTRIES) {
      for (const { value: kind } of TYPE_KINDS) {
        await import(/* @vite-ignore */ join(folder, `${id}-${kind}.ts`));
      }
    }
    expect("owned" in globalThis).toBe(false);
  });
});

describe("what it says", () => {
  const tsOf = (schema: object) =>
    typesText(namedTypes(readSchema({}, schema), "Value"), "typescript");

  it("keeps descriptions, limits and formats as comments", () => {
    expect(
      tsOf(
        object({
          a: { type: "integer", minimum: 1, description: "One.\nTwo." },
          b: { type: "string", format: "date-time" },
        }),
      ),
    ).toBe(`export type Value = {
  /**
   * One.
   * Two.
   * @minimum 1
   */
  a?: number;
  /** @format date-time */
  b?: string;
};
`);
  });

  it("says what is left out", () => {
    const cut: ApiSchema = { type: "any", cut: "size" };
    const code = (schema: ApiSchema) =>
      typesText(namedTypes(schema, "Value"), "zod");
    expect(code({ type: "array", items: cut })).toContain("Too large");
    expect(typesText(namedTypes(LOOP), "effect")).toContain(
      "Order again, which contains itself.",
    );
    expect(
      code(readSchema({}, { type: "string", pattern: "(?P<name>a)" })),
    ).toContain("@pattern (?P<name>a)");
    expect(
      tsOf({
        type: "object",
        properties: JSON.parse('{"__proto__":{},"a":{}}'),
      }),
    ).toContain("// A field called __proto__ is left out.");
  });

  it("writes out what nobody can see", () => {
    const schema = object({ "a\u202e": { ...text, description: "b\u200b" } });
    for (const { value: kind } of TYPE_KINDS) {
      const code = typesText(namedTypes(readSchema({}, schema), "V"), kind);
      expect(code).not.toMatch(/[\u202e\u200b]/);
      expect(code).toContain('"a\\u202e"');
    }
  });
});

describe("names", () => {
  it.each([
    ["Order", "Order"],
    ["order_item-list", "OrderItemList"],
    ["2FA", "Type2FA"],
    ["class", "Class"],
    ["Schema", "SchemaData"],
    ["Error", "ErrorData"],
    ["", "TypeData"],
    ["größe", "Größe"],
    ["a\u3164\u202eb", "Ab"],
    ["注文", "注文"],
    ["*/ x", "X"],
  ])("%j is %s", (given, name) => expect(typeName(given)).toBe(name));

  it("come from the document or the endpoint, and never twice", () => {
    const names = (types: NamedSchema[]) =>
      exportsOf(typesText(types, "typescript"));
    const by = (id: string) => readOperation(apiDocument, id)!;
    expect(names(inputTypes(by("POST /orders")))).toEqual(["NewOrder"]);
    expect(names(inputTypes(by("POST /orders/{id}/refund")))).toEqual([
      "RefundOrderBody",
      "RefundOrderParams",
    ]);
    expect(names(outputTypes(by("GET /orders/{id}")))).toEqual(["Order"]);
    const schema: ApiSchema = { type: "string" };
    expect(
      names(["a b", "A-B", "AB", "AB2"].map((name) => ({ name, schema }))),
    ).toEqual(["AB", "AB2", "AB3", "AB22"]);
  });
});

describe("what an endpoint takes and gives", () => {
  const by = (call: object) =>
    readOperation({ paths: { "/a": { post: call } } }, "POST /a")!;
  const content = (schema: object) => ({
    content: { "application/json": { schema } },
  });

  it("has nothing where the document says nothing", () => {
    expect(inputTypes(by({}))).toEqual([]);
    expect(outputTypes(by({}))).toEqual([]);
    expect(
      outputTypes(by({ responses: { 204: {}, 404: content(text) } })),
    ).toEqual([]);
    expect(inputTypes(by({ requestBody: content({}) }))).toEqual([]);
  });

  it("takes the first good answer that has a schema, or the default", () => {
    const output = (responses: object) =>
      outputTypes(by({ responses })).map(({ schema }) => schema.type);
    const number = content({ type: "number" });
    expect(
      output({ 200: {}, 201: content(text), 202: number, default: number }),
    ).toEqual(["string"]);
    expect(output({ default: number, 500: content(text) })).toEqual(["number"]);
    expect(output({ 204: {}, default: number })).toEqual([]);
    expect(output({ "2XX": number })).toEqual(["number"]);
  });

  it("has the values of the address and the headers in one object", () => {
    const [params] = inputTypes(
      by({
        parameters: [
          { name: "id", in: "path", schema: text },
          { name: "id", in: "query", schema: { type: "integer" } },
          { name: "X-Note", in: "header", schema: text },
          { name: "seen", in: "cookie", schema: text },
        ],
      }),
    );
    expect(typesText([params!], "typescript")).toBe(`export type PostAParams = {
  path: {
    id: string;
  };
  query?: {
    id?: number;
  };
  header?: {
    "X-Note"?: string;
  };
};
`);
  });
});
