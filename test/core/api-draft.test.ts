import { describe, expect, it } from "vitest";
import { readOperation } from "../../registry/core/api";
import {
  addToDraft,
  backToForm,
  editDraft,
  formSections,
  hasForm,
  pathKey,
  readDraft,
  removeFromDraft,
  startDraft,
  writeByHand,
  type DraftPath,
  type RequestDraft,
} from "../../registry/core/api-draft";

const operationOf = (post: object) =>
  readOperation({ paths: { "/orders/{id}": { post } } }, "POST /orders/{id}")!;
const bodyOf = (schema: object, required = true) =>
  operationOf({
    requestBody: { required, content: { "application/json": { schema } } },
  });

const order = {
  type: "object",
  required: ["customerId", "items", "express"],
  properties: {
    customerId: { type: "string", example: "cus_4417" },
    items: {
      type: "array",
      minItems: 1,
      maxItems: 3,
      items: {
        type: "object",
        required: ["sku", "quantity"],
        properties: {
          sku: { type: "string" },
          quantity: { type: "integer", minimum: 1 },
        },
      },
    },
    express: { type: "boolean" },
    gift: { type: "boolean" },
    note: { type: "string", maxLength: 5 },
    address: {
      type: "object",
      required: ["city"],
      properties: { city: { type: "string" }, zip: { type: "string" } },
    },
    meta: {},
  },
};
const operation = bodyOf(order);
const at = (...path: DraftPath) => ["body", ...path];
const edit = (
  draft: RequestDraft,
  ...changes: Array<[DraftPath, string | boolean | null]>
) =>
  changes.reduce(
    (now, [path, value]) => editDraft(now, at(...path), value),
    draft,
  );
const errorsOf = (draft: RequestDraft, from = operation) =>
  Object.fromEntries(
    [...readDraft(from, draft).errors].map(([key, message]) => [
      (JSON.parse(key) as DraftPath).slice(1).join("."),
      message,
    ]),
  );
const filled = edit(
  startDraft(operation),
  [["items", 0, "sku"], "PLT-024"],
  [["items", 0, "quantity"], "2"],
);

describe("a draft", () => {
  it("starts with the examples, one of each item that has to be there, and nothing else", () => {
    expect(startDraft(operation).body).toEqual({
      customerId: "cus_4417",
      items: [{ sku: "", quantity: "" }],
      express: false,
      gift: null,
      note: "",
      address: null,
      meta: "",
    });
  });

  it("leaves out what is not filled in, and sends a switch that is off", () => {
    expect(readDraft(operation, filled)).toEqual({
      call: {
        path: {},
        query: {},
        header: {},
        cookie: {},
        body: {
          customerId: "cus_4417",
          items: [{ sku: "PLT-024", quantity: 2 }],
          express: false,
        },
      },
      errors: new Map(),
    });
  });

  it("opens an object, and leaves it out again", () => {
    const open = addToDraft(operation, filled, at("address"));
    expect(errorsOf(open)).toEqual({ "address.city": "This is required." });
    const done = edit(open, [["address", "city"], "Pune"]);
    expect(readDraft(operation, done).call.body).toMatchObject({
      address: { city: "Pune" },
    });
    expect(
      readDraft(operation, edit(done, [["address"], null])).call.body,
    ).not.toHaveProperty("address");
  });

  it("adds and removes items, and keeps the others", () => {
    const two = edit(
      addToDraft(operation, filled, at("items")),
      [["items", 1, "sku"], "B"],
      [["items", 1, "quantity"], "1"],
    );
    expect(readDraft(operation, two).call.body).toMatchObject({
      items: [{ sku: "PLT-024" }, { sku: "B" }],
    });
    expect(
      readDraft(operation, removeFromDraft(two, at("items", 0))).call.body,
    ).toMatchObject({ items: [{ sku: "B", quantity: 1 }] });
    const says = (draft: RequestDraft) =>
      formSections(operation, draft, new Map())[0]!.rows.flatMap((row) =>
        row.kind === "remove"
          ? [row.label]
          : row.name === "items"
            ? [row.action?.full ? "full" : row.action?.says]
            : [],
      );
    // One has to stay, and three are all there can be.
    expect(says(filled)).toEqual(["Add another"]);
    expect(says(addToDraft(operation, two, at("items")))).toEqual([
      "full",
      "Remove item 1 of items",
      "Remove item 2 of items",
      "Remove item 3 of items",
    ]);
  });
});

describe("the checks", () => {
  it("say what is wrong beside the field it is about", () => {
    expect(errorsOf(startDraft(operation))).toEqual({
      "items.0.sku": "This is required.",
      "items.0.quantity": "This is required.",
    });
    const quantity = (text: string) =>
      errorsOf(edit(filled, [["items", 0, "quantity"], text]))[
        "items.0.quantity"
      ];
    expect(quantity("0")).toBe("This has to be 1 or more.");
    for (const text of ["1.5", "abc", "0x10", "1e999", "Infinity", "1 2"]) {
      expect(quantity(text), text).toMatch(/number\.$/);
    }
    expect(quantity("9007199254740993")).toMatch(/too large/);
    expect(quantity(" 7 ")).toBeUndefined();
    expect(errorsOf(edit(filled, [["note"], "too long"]))).toEqual({
      note: "This can have at most 5 characters.",
    });
    expect(errorsOf(edit(filled, [["note"], "👍👍👍👍👍"]))).toEqual({});
    expect(errorsOf(edit(filled, [["meta"], "{"])).meta).toMatch(/not JSON/);
  });

  it("do not run a pattern of the document, which may never end", () => {
    const evil = bodyOf({
      type: "object",
      properties: { a: { type: "string", pattern: "^(a+)+$" } },
    });
    const draft = editDraft(startDraft(evil), at("a"), `${"a".repeat(60)}!`);
    const before = performance.now();
    expect(errorsOf(draft, evil)).toEqual({});
    expect(performance.now() - before).toBeLessThan(200);
  });

  it("keep a path field from leading somewhere else", () => {
    const item = operationOf({ parameters: [{ name: "id", in: "path" }] });
    for (const value of ["", ".", ".."]) {
      const draft = editDraft(startDraft(item), ["path", "id"], value);
      const { call, errors } = readDraft(item, draft);
      expect(errors.has(pathKey(["path", "id"])), value).toBe(true);
      expect(call.path).toEqual({});
    }
  });

  it("let an optional body be left out as a whole", () => {
    const optional = bodyOf(
      { type: "object", properties: { note: { type: "string" } } },
      false,
    );
    expect(readDraft(optional, startDraft(optional))).toEqual({
      call: { path: {}, query: {}, header: {}, cookie: {} },
      errors: new Map(),
    });
  });
});

describe("a body written by hand", () => {
  it("goes there and back without losing anything", () => {
    const byHand = writeByHand(operation, filled);
    expect(JSON.parse(byHand.json!)).toEqual(
      readDraft(operation, filled).call.body,
    );
    expect(backToForm(operation, byHand)).toEqual(filled);
  });

  it("stays when the form cannot hold it", () => {
    const draft = (value: unknown) => ({
      ...filled,
      json: typeof value === "string" ? value : JSON.stringify(value),
    });
    for (const value of [
      "{",
      { unknown: 1 },
      { note: "" },
      { note: null },
      { items: "x" },
      [],
    ]) {
      expect(backToForm(operation, draft(value))).toHaveProperty("problem");
    }
  });

  it("is checked like the form, and names the place", () => {
    const problem = (json: string) => {
      const draft = { ...filled, json };
      const { errors } = readDraft(operation, draft);
      return formSections(operation, draft, errors)[0]!.error;
    };
    expect(problem("[]")).toBe("This has to be an object.");
    expect(
      problem(
        '{"customerId":"a","express":true,"items":[{"sku":"x","quantity":0}]}',
      ),
    ).toBe("items 1 quantity: This has to be 1 or more.");
    expect(problem("")).toBe("This is required.");
    expect(problem("{oops")).toMatch(/not JSON/);
  });

  it("is the only way for what a form cannot express", () => {
    for (const schema of [
      { oneOf: [{ type: "string" }, { type: "object" }] },
      { type: "array", items: { type: "string" } },
      { type: "object" },
      {},
    ]) {
      const other = bodyOf(schema);
      expect(hasForm(other)).toBe(false);
      expect(startDraft(other).json).toBe("");
    }
  });

  it("says that a file cannot be sent from here", () => {
    const upload = operationOf({
      requestBody: { content: { "multipart/form-data": {} } },
    });
    const [section] = formSections(upload, startDraft(upload), new Map());
    expect(section!.note).toMatch(/multipart\/form-data/);
    expect(readDraft(upload, startDraft(upload)).call.body).toBeUndefined();
  });
});

it("keeps a field with the name of a built-in one", () => {
  const strange = bodyOf(
    JSON.parse(
      '{"type":"object","required":["constructor"],"properties":{"__proto__":{"type":"string"},"constructor":{"type":"string"}}}',
    ),
  );
  let draft = startDraft(strange);
  expect(errorsOf(draft, strange)).toEqual({
    constructor: "This is required.",
  });
  draft = edit(draft, [["__proto__"], "a"], [["constructor"], "b"]);
  expect(JSON.stringify(readDraft(strange, draft).call.body)).toBe(
    '{"__proto__":"a","constructor":"b"}',
  );
});
