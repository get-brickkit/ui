import { describe, expect, it } from "vitest";
import {
  readEndpoints,
  readOperation,
  readSchema,
  typeWords,
  type ApiSchema,
} from "../../registry/core/api";
import { schemaRows } from "../../registry/core/schema-rows";

const depthOf = (schema: ApiSchema): number =>
  1 +
  Math.max(
    0,
    ...[
      ...(schema.fields ?? []).map((field) => field.schema),
      ...(schema.alternatives ?? []),
      ...(schema.items ? [schema.items] : []),
    ].map(depthOf),
  );
const with_ = (schemas: object, paths: object = {}) => ({
  openapi: "3.1.0",
  paths,
  components: { schemas },
});
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });

describe("readSchema", () => {
  it("stops where a schema contains itself", () => {
    const document = with_({
      Node: {
        type: "object",
        properties: {
          value: { type: "string" },
          children: { type: "array", items: ref("Node") },
        },
      },
    });
    const schema = readSchema(document, ref("Node"));
    expect(schema.name).toBe("Node");
    expect(schema.fields![1]!.schema.items).toEqual({
      type: "any",
      name: "Node",
      cut: "loop",
    });
  });

  it("stops at references that only point at each other", () => {
    const document = with_({ A: ref("B"), B: ref("A") });
    expect(readSchema(document, ref("A")).type).toBe("any");
  });

  it("does not follow a reference out of the document, or to nothing", () => {
    for (const $ref of [
      "https://evil.example/schema.json#/A",
      "other.yaml#/A",
      "#/components/schemas/Gone",
      "#/__proto__/toString",
      "#/constructor",
      "",
    ]) {
      expect(readSchema(with_({}), { $ref }).type).toBe("any");
    }
  });

  it("reads escaped names in a reference", () => {
    const document = with_({ "a/b~c d": { type: "integer" } });
    const $ref = "#/components/schemas/a~1b~0c%20d";
    expect(readSchema(document, { $ref }).type).toBe("integer");
  });

  it("gives up on a document that multiplies, and stays quick", () => {
    const schemas = Object.fromEntries(
      Array.from({ length: 30 }, (_, level) => [
        `L${level}`,
        {
          type: "object",
          properties: Object.fromEntries(
            Array.from({ length: 10 }, (_, each) => [
              `f${each}`,
              ref(`L${level + 1}`),
            ]),
          ),
        },
      ]),
    );
    const before = performance.now();
    const schema = readSchema(with_(schemas), ref("L0"));
    expect(performance.now() - before).toBeLessThan(1000);
    expect(depthOf(schema)).toBeLessThan(20);
    expect(JSON.stringify(schema)).toContain('"cut":"size"');
  });

  it("adds up an allOf, and lets the schema's own words win", () => {
    const document = with_({
      Base: {
        title: "Base",
        type: "object",
        description: "of the base",
        required: ["id"],
        properties: { id: { type: "string" } },
      },
    });
    const schema = readSchema(document, {
      allOf: [
        ref("Base"),
        { required: ["at"], properties: { at: { type: "integer" } } },
      ],
      description: "its own",
    });
    expect(schema.description).toBe("its own");
    expect(schema.name).toBeUndefined();
    expect(schema.fields!.map((each) => [each.name, each.required])).toEqual([
      ["id", true],
      ["at", true],
    ]);
  });

  it("reads null in all the ways it is written", () => {
    for (const schema of [
      { type: "string", nullable: true },
      { type: ["string", "null"] },
      { anyOf: [{ type: "string" }, { type: "null" }] },
    ]) {
      expect(readSchema({}, schema)).toEqual({
        type: "string",
        nullable: true,
      });
    }
    expect(readSchema({}, { enum: ["a", null] })).toMatchObject({
      nullable: true,
      choices: ["a"],
    });
  });

  it("keeps the fields beside a oneOf in each alternative", () => {
    const schema = readSchema(
      {},
      {
        type: "object",
        required: ["id"],
        properties: { id: { type: "string" } },
        oneOf: [
          { title: "Card", properties: { card: { type: "string" } } },
          { title: "Bank", properties: { iban: { type: "string" } } },
        ],
      },
    );
    expect(schema.type).toBe("either");
    expect(
      schema.alternatives!.map((each) => each.fields!.map(({ name }) => name)),
    ).toEqual([
      ["id", "card"],
      ["id", "iban"],
    ]);
    expect(typeWords(schema)).toBe("one of 2");
  });

  it("reads the limits of both versions of OpenAPI", () => {
    expect(
      readSchema({}, { type: "number", minimum: 1, exclusiveMinimum: true })
        .limits,
    ).toEqual({ above: 1 });
    expect(
      readSchema({}, { type: "number", exclusiveMaximum: 9 }).limits,
    ).toEqual({ below: 9 });
  });

  it("marks what is a secret, and leaves out what the other side writes", () => {
    const source = {
      type: "object",
      properties: {
        id: { type: "string", readOnly: true },
        password: { type: "string", writeOnly: true },
        code: { type: "string", format: "password" },
        passport: { type: "string" },
      },
    };
    const names = (side: "request" | "answer") =>
      readSchema({}, source, side).fields!.map((each) => each.name);
    expect(names("request")).toEqual(["password", "code", "passport"]);
    expect(names("answer")).toEqual(["id", "code", "passport"]);
    expect(
      readSchema({}, source, "request").fields!.map(
        (each) => each.schema.secret === true,
      ),
    ).toEqual([true, true, false]);
  });
});

describe("a malformed document", () => {
  const wrong = [
    undefined,
    null,
    3,
    "text",
    [],
    {},
    { paths: null },
    { paths: [] },
    { paths: { "/a": null, "/b": 3, "/c": { get: null, post: "x" } } },
    { tags: "x", paths: { "/a": { get: { tags: [null, 3], summary: 4 } } } },
  ];
  it.each(wrong.map((each) => [JSON.stringify(each), each]))(
    "%s has no endpoint that breaks the list",
    (_, document) => {
      for (const { endpoints } of readEndpoints(document)) {
        for (const { id } of endpoints) {
          expect(readOperation(document, id)).not.toBeNull();
        }
      }
      expect(readOperation(document, "GET /nothing")).toBeNull();
      expect(readOperation(document, "GET __proto__")).toBeNull();
      expect(readOperation(document, "")).toBeNull();
    },
  );

  it("reads the rest when parts of an endpoint are wrong", () => {
    const document = {
      paths: {
        "/a/{id}": {
          parameters: [null, 3, { name: "id" }, { $ref: "#/gone" }],
          post: {
            parameters: [
              { name: "id", in: "path" },
              { name: "x\r\nEvil: 1", in: "header" },
              { name: "Authorization", in: "header" },
              { name: "n", in: "body" },
              { name: "q", in: "query", style: "strange", schema: 3 },
            ],
            requestBody: { content: { "a\nb": {} } },
            responses: { 200: null, default: { description: 4 } },
            security: [{ gone: [] }],
          },
        },
      },
      servers: [null, { url: 3 }, { url: "javascript:alert(1)" }],
    };
    expect(readOperation(document, "POST /a/{id}")).toMatchObject({
      title: "/a/{id}",
      server: "",
      body: null,
      secrets: [],
      parameters: [
        { name: "id", in: "path", required: true },
        { name: "q", in: "query", style: "form", explode: true },
      ],
      answers: [
        { status: "200", schema: null },
        { status: "default", schema: null },
      ],
    });
  });
});

describe("readEndpoints", () => {
  const document = {
    tags: [{ name: "Orders" }, { name: "Empty" }],
    paths: {
      "/health": { get: {} },
      "/orders": {
        get: { tags: ["Orders"], operationId: "orders.listAll" },
        post: {
          tags: ["Orders"],
          summary: "Create an order",
          deprecated: true,
        },
      },
    },
  };
  it("groups by tag in the order of the document", () => {
    expect(
      readEndpoints(document).map(({ title, endpoints }) => [
        title,
        endpoints.map((each) => `${each.id}: ${each.title}`),
      ]),
    ).toEqual([
      ["Orders", ["GET /orders: List all", "POST /orders: Create an order"]],
      ["", ["GET /health: /health"]],
    ]);
  });
});

describe("readOperation", () => {
  it("knows how to sign in, and where the API is", () => {
    const document = {
      servers: [
        {
          url: "https://{region}.shop.dev/v1/",
          variables: { region: { default: "eu" } },
        },
      ],
      security: [{ key: [] }],
      components: {
        securitySchemes: {
          key: { type: "apiKey", in: "header", name: "X-Api-Key" },
          bearer: { type: "http", scheme: "bearer" },
        },
      },
      paths: {
        "/a": { get: {}, put: { security: [{ bearer: [] }] } },
        "/open": { get: { security: [] } },
      },
    };
    expect(readOperation(document, "GET /a")).toMatchObject({
      server: "https://eu.shop.dev/v1",
      secrets: [{ in: "header", name: "X-Api-Key", prefix: "" }],
    });
    expect(readOperation(document, "PUT /a")!.secrets).toMatchObject([
      { name: "Authorization", prefix: "Bearer " },
    ]);
    expect(readOperation(document, "GET /open")!.secrets).toEqual([]);
  });
});

describe("schemaRows", () => {
  const schema = readSchema(
    {},
    {
      type: "object",
      required: ["items"],
      properties: {
        items: {
          type: "array",
          minItems: 1,
          items: {
            type: "object",
            properties: {
              size: { type: "object", properties: { cm: { type: "number" } } },
            },
          },
        },
      },
    },
  );
  const seen = (turned: string[]) =>
    schemaRows(schema, turned).map((row) => `${row.name} ${row.open}`);
  it("opens the first levels, and turns the ones that are pressed", () => {
    expect(seen([])).toEqual(["items true", "size false"]);
    expect(seen(["0/0"])).toEqual(["items true", "size true", "cm null"]);
    expect(seen(["0"])).toEqual(["items false"]);
    expect(schemaRows(schema, [])[0]).toMatchObject({
      type: "array",
      required: true,
      facts: ["at least 1 item"],
    });
  });
});
