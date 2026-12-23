import { describe, expect, it, vi } from "vitest";
import {
  argumentsFromValues,
  callKey,
  defaultValues,
  fieldsFromSchema,
  McpCaller,
  readForm,
  readRawArguments,
  valuesFromArguments,
} from "~registry/core/mcp";

const schema = {
  type: "object",
  required: ["path", "deep"],
  properties: {
    path: { type: "string", title: "Path" },
    limit: { type: "integer", minimum: 1, maximum: 10, default: 5 },
    mode: { enum: ["fast", "", 0, null] },
    dry: { type: "boolean" },
    deep: { type: "object" },
  },
};
const fields = fieldsFromSchema(schema)!;

describe("forms from JSON Schema", () => {
  it("has a field per property, and JSON for what a form cannot show", () => {
    expect(fields.map((field) => `${field.name} ${field.kind}`)).toEqual([
      "path text",
      "limit number",
      "mode choice",
      "dry boolean",
      "deep json",
    ]);
    expect(fields.map((field) => field.required)).toEqual([
      true,
      false,
      false,
      false,
      true,
    ]);
  });

  it.each([
    [{ oneOf: [] }],
    [{ type: "string" }],
    [{ $ref: "#/x" }],
    [{ type: "object", additionalProperties: true }],
    ["nonsense"],
  ])("leaves %j to raw JSON", (each) => {
    expect(fieldsFromSchema(each as never)).toBeNull();
  });

  it("tells the text 1 from the number 1", () => {
    const [field] = fieldsFromSchema({
      type: "object",
      properties: { level: { enum: ["1", 1, "2"] } },
    })!;
    expect(field).toMatchObject({
      options: [{ label: '"1"' }, { label: "1" }, { label: "2" }],
    });
  });

  it("reads typed values, and leaves out what was left empty", () => {
    const start = defaultValues(fields, schema);
    expect(start).toEqual([undefined, "5", undefined, undefined, undefined]);
    expect(readForm(fields, ["a.txt", "7", "2", undefined, "{}"])).toEqual({
      ok: true,
      args: { path: "a.txt", limit: 7, mode: 0, deep: {} },
    });
  });

  it("says what is wrong, field by field", () => {
    expect(readForm(fields, ["", "2.5", undefined, true, "{"])).toMatchObject({
      ok: false,
      errors: [
        "Fill this in.",
        "Enter a whole number.",
        null,
        null,
        expect.stringMatching(/^This is not JSON\./),
      ],
    });
    expect(readForm(fields, ["a", "11", undefined, true, "1"])).toMatchObject({
      errors: [null, "Enter 10 or less.", null, null, null],
    });
  });

  it("goes to JSON and back without losing a value", () => {
    const values = ["a.txt", "7", "1", false, '{\n  "x": 1\n}'];
    const source = argumentsFromValues(fields, values);
    expect(valuesFromArguments(fields, source)).toEqual({ values });
    expect(valuesFromArguments(fields, '{"other":1}')).toHaveProperty("error");
    expect(valuesFromArguments(fields, '{"mode":"slow"}')).toHaveProperty(
      "error",
    );
  });

  it("takes a blank for nothing, and not for 0", () => {
    const blank = ["a", " ", undefined, undefined, " \n"];
    expect(readForm(fields, blank)).toMatchObject({
      errors: [null, null, null, null, "Fill this in."],
    });
    expect(readForm(fields, ["a", " ", undefined, undefined, "1"])).toEqual({
      ok: true,
      args: { path: "a", deep: 1 },
    });
    expect(argumentsFromValues(fields, blank)).toBe('{\n  "path": "a"\n}');
    // Spaces can be a text.
    expect(argumentsFromValues(fields, [" "])).toContain('" "');
  });

  it.each(['{"path":5}', '{"path":{"a":1}}', '{"path":""}', '{"limit":"5"}'])(
    "does not take %s into the form as something else",
    (source) => {
      expect(valuesFromArguments(fields, source)).toHaveProperty("error");
    },
  );

  it("keeps a property named __proto__ a property", () => {
    const odd = fieldsFromSchema(
      JSON.parse('{"properties":{"__proto__":{"type":"string"}}}'),
    )!;
    const read = readForm(odd, ["x"]);
    expect(JSON.stringify(read)).toBe('{"ok":true,"args":{"__proto__":"x"}}');
  });

  it("wants an object as raw arguments", () => {
    expect(readRawArguments("")).toEqual({ value: {} });
    expect(readRawArguments("[1]")).toHaveProperty("error");
  });
});

describe("McpCaller", () => {
  it("makes one call at a time per tool, and puts the answer where it belongs", async () => {
    const caller = new McpCaller();
    const send = vi.fn(async () => ({
      content: [{ type: "text", text: "ok" }],
    }));
    caller.call(send, "s", "one", {});
    caller.call(send, "s", "one", {});
    caller.call(() => Promise.reject(new Error("gone")), "s", "two", {});
    await vi.waitFor(() =>
      expect(caller.getSnapshot().get(callKey("s", "two"))).toMatchObject({
        status: "failed",
        error: "gone",
      }),
    );
    expect(send).toHaveBeenCalledTimes(1);
    expect(caller.getSnapshot().get(callKey("s", "one"))?.status).toBe("done");
  });
});
