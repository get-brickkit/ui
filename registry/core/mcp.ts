import { errorMessage, formatJson, type JsonValue } from "./format";
import type { Tone } from "./tone";

export type McpServer = {
  id: string;
  name: string;
  status:
    | { type: "connecting" }
    | { type: "connected" }
    | { type: "auth-required"; message?: string }
    | { type: "failed"; error: string }
    | { type: "disconnected" };
  tools: McpTool[];
};

/** As MCP's `tools/list` gives it. Everything in it is the server's own word. */
export type McpTool = {
  name: string;
  title?: string;
  description?: string;
  inputSchema?: JsonValue;
  annotations?: {
    readOnlyHint?: boolean;
    destructiveHint?: boolean;
    idempotentHint?: boolean;
    openWorldHint?: boolean;
  };
};

/** As MCP's `tools/call` gives it. */
export type McpResult = {
  content?: ReadonlyArray<{ type: string; text?: string }>;
  structuredContent?: JsonValue;
  isError?: boolean;
};

export const SERVER_STATUS: Record<
  McpServer["status"]["type"],
  { label: string; tone: Tone }
> = {
  connecting: { label: "Connecting", tone: "running" },
  connected: { label: "Connected", tone: "good" },
  "auth-required": { label: "Sign-in needed", tone: "waiting" },
  failed: { label: "Failed", tone: "bad" },
  disconnected: { label: "Disconnected", tone: "muted" },
};

/** What the server claims about a tool. Claims, because it can say anything. */
export function toolHints(tool: McpTool): string[] {
  const { annotations } = tool;
  if (!annotations) return [];
  return [
    annotations.readOnlyHint === true ? "Says it only reads" : null,
    annotations.destructiveHint === true ? "Says it can delete data" : null,
    annotations.idempotentHint === true ? "Says it is safe to repeat" : null,
    annotations.openWorldHint === true ? "Says it reaches other systems" : null,
  ].filter((hint) => hint !== null);
}

// Form fields from JSON Schema

export type FormField = {
  name: string;
  label: string;
  description: string | null;
  required: boolean;
} & (
  | { kind: "text"; multiline: boolean }
  | {
      kind: "number";
      integer: boolean;
      minimum: number | null;
      maximum: number | null;
    }
  | { kind: "boolean" }
  | { kind: "choice"; options: Array<{ label: string; value: JsonValue }> }
  /** Anything the other kinds cannot express, typed as JSON. */
  | { kind: "json" }
);

/** One value per field, in the same order. Undefined is left out of the call. */
export type FormValues = ReadonlyArray<string | boolean | undefined>;

type Schema = { [key: string]: JsonValue };
const isObject = (value: JsonValue | undefined): value is Schema =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const own = (schema: Schema, key: string): JsonValue | undefined =>
  Object.hasOwn(schema, key) ? schema[key] : undefined;
const text = (value: JsonValue | undefined) =>
  typeof value === "string" && value.trim() ? value : null;
const number = (value: JsonValue | undefined) =>
  typeof value === "number" ? value : null;

/** Rules across fields. A form would have to ignore them, so there is none. */
const WHOLE = ["oneOf", "anyOf", "allOf", "not", "if", "$ref"];

/**
 * The fields of a tool's input, or null when a form cannot stand for the
 * schema and the caller has to write JSON.
 */
export function fieldsFromSchema(
  schema: JsonValue | undefined,
): FormField[] | null {
  if (schema === undefined) return [];
  if (!isObject(schema)) return null;
  if (WHOLE.some((key) => own(schema, key) !== undefined)) return null;
  const type = own(schema, "type");
  if (type !== undefined && type !== "object") return null;
  const properties = own(schema, "properties") ?? {};
  if (!isObject(properties)) return null;
  const names = Object.entries(properties);
  // An open object with nothing named in it needs JSON to be of any use.
  const open = own(schema, "additionalProperties");
  if (names.length === 0 && (open === true || isObject(open))) return null;
  const required = own(schema, "required");
  const needed = new Set(Array.isArray(required) ? required : []);
  return names.map(([name, property]) => ({
    name,
    label: (isObject(property) && text(own(property, "title"))) || name,
    description:
      (isObject(property) && text(own(property, "description"))) || null,
    required: needed.has(name),
    ...fieldKind(property),
  }));
}

type FieldKind = FormField extends infer F
  ? F extends FormField
    ? Omit<F, "name" | "label" | "description" | "required">
    : never
  : never;

/** The text "1" gets quotes when the number 1 is a choice too. */
function choiceLabel(value: JsonValue, choices: readonly JsonValue[]): string {
  if (value === "") return "(empty)";
  const label = formatJson(value);
  return typeof value === "string" &&
    choices.some((each) => each !== value && formatJson(each) === label)
    ? JSON.stringify(value)
    : label;
}

function fieldKind(schema: JsonValue): FieldKind {
  if (!isObject(schema)) return { kind: "json" };
  if (WHOLE.some((key) => own(schema, key) !== undefined)) {
    return { kind: "json" };
  }
  const choices = own(schema, "enum");
  if (Array.isArray(choices)) {
    return choices.length === 0
      ? { kind: "json" }
      : {
          kind: "choice",
          options: choices.map((value) => ({
            label: choiceLabel(value, choices),
            value,
          })),
        };
  }
  switch (own(schema, "type")) {
    case "string":
      return {
        kind: "text",
        multiline: (number(own(schema, "maxLength")) ?? 0) > 200,
      };
    case "number":
    case "integer":
      return {
        kind: "number",
        integer: own(schema, "type") === "integer",
        minimum: number(own(schema, "minimum")),
        maximum: number(own(schema, "maximum")),
      };
    case "boolean":
      return { kind: "boolean" };
    default:
      return { kind: "json" };
  }
}

/** Starting values: the schema's defaults, and nothing for the rest. */
export function defaultValues(
  fields: readonly FormField[],
  schema: JsonValue | undefined,
): FormValues {
  const properties =
    isObject(schema) && isObject(own(schema, "properties"))
      ? (own(schema, "properties") as Schema)
      : {};
  return fields.map((field) => {
    const property = own(properties, field.name);
    const value = isObject(property) ? own(property, "default") : undefined;
    if (value === undefined) {
      // An unset optional flag is left out, so the tool's own default holds.
      return field.kind === "boolean" && field.required ? false : undefined;
    }
    return toFormValue(field, value);
  });
}

/** The value as the form holds it, or undefined when it would become another. */
function toFormValue(
  field: FormField,
  value: JsonValue,
): string | boolean | undefined {
  switch (field.kind) {
    case "boolean":
      return typeof value === "boolean" ? value : undefined;
    case "choice": {
      const index = field.options.findIndex(
        (option) => JSON.stringify(option.value) === JSON.stringify(value),
      );
      return index < 0 ? undefined : String(index);
    }
    case "json":
      return JSON.stringify(value, null, 2);
    case "number":
      return typeof value === "number" ? String(value) : undefined;
    case "text":
      // An empty box is left out, so it cannot stand for an empty text.
      return typeof value === "string" && value !== "" ? value : undefined;
  }
}

/** Fills the form from written JSON, or says why the form cannot hold it. */
export function valuesFromArguments(
  fields: readonly FormField[],
  source: string,
): { values: FormValues } | { error: string } {
  const read = readRawArguments(source);
  if ("error" in read) return read;
  const args = read.value as Schema;
  const extra = Object.keys(args).find(
    (key) => !fields.some((field) => field.name === key),
  );
  if (extra !== undefined) {
    return { error: `The form has no field for "${extra}".` };
  }
  const values: Array<string | boolean | undefined> = [];
  for (const field of fields) {
    const value = own(args, field.name);
    const typed = value === undefined ? undefined : toFormValue(field, value);
    if (value !== undefined && typed === undefined) {
      return { error: `The form cannot show the value of "${field.name}".` };
    }
    values.push(typed);
  }
  return { values };
}

/** Nothing to send. Only a text can be made of spaces. */
const isBlank = (
  field: FormField,
  value: string | boolean | undefined,
): value is undefined =>
  value === undefined ||
  value === "" ||
  (field.kind !== "text" && typeof value === "string" && value.trim() === "");

/** The JSON that stands for the form so far. Fields with mistakes are left out. */
export function argumentsFromValues(
  fields: readonly FormField[],
  values: FormValues,
): string {
  const entries = fields.flatMap((field, index) => {
    const value = values[index];
    if (isBlank(field, value)) return [];
    const read = readField(field, value);
    return "error" in read ? [] : [[field.name, read.value] as const];
  });
  return JSON.stringify(Object.fromEntries(entries), null, 2);
}

export type FormResult =
  | { ok: true; args: JsonValue }
  /** One message per field, in the same order. Null is fine. */
  | { ok: false; errors: Array<string | null> };

/** Turns what was typed into the tool's arguments, or says what is wrong. */
export function readForm(
  fields: readonly FormField[],
  values: FormValues,
): FormResult {
  const entries: Array<[string, JsonValue]> = [];
  const errors = fields.map((field, index): string | null => {
    const value = values[index];
    if (isBlank(field, value)) {
      return field.required ? "Fill this in." : null;
    }
    const read = readField(field, value);
    if ("error" in read) return read.error;
    entries.push([field.name, read.value]);
    return null;
  });
  // `fromEntries` keeps a field named "__proto__" an ordinary field.
  return errors.some((error) => error !== null)
    ? { ok: false, errors }
    : { ok: true, args: Object.fromEntries(entries) };
}

function readField(
  field: FormField,
  value: string | boolean,
): { value: JsonValue } | { error: string } {
  switch (field.kind) {
    case "text":
    case "boolean":
      return { value };
    case "choice": {
      const option = field.options[Number(value)];
      return option ? { value: option.value } : { error: "Choose one." };
    }
    case "number": {
      const amount = Number(value);
      if (!Number.isFinite(amount)) return { error: "Enter a number." };
      if (field.integer && !Number.isInteger(amount)) {
        return { error: "Enter a whole number." };
      }
      if (field.minimum !== null && amount < field.minimum) {
        return { error: `Enter ${field.minimum} or more.` };
      }
      if (field.maximum !== null && amount > field.maximum) {
        return { error: `Enter ${field.maximum} or less.` };
      }
      return { value: amount };
    }
    case "json":
      return readJson(String(value));
  }
}

export function readJson(
  source: string,
): { value: JsonValue } | { error: string } {
  try {
    return { value: JSON.parse(source) as JsonValue };
  } catch (error) {
    return { error: `This is not JSON. ${errorMessage(error)}` };
  }
}

/** Reads the raw JSON box. Tools take an object, and nothing means none. */
export function readRawArguments(
  source: string,
): { value: JsonValue } | { error: string } {
  if (source.trim() === "") return { value: {} };
  const read = readJson(source);
  if ("error" in read) return read;
  return isObject(read.value)
    ? read
    : { error: 'Arguments are an object, like {"path": "a.txt"}.' };
}

// Calls

export type McpCall =
  | { status: "calling"; startedAt: number }
  | { status: "done"; result: McpResult; durationMs: number }
  /** The call never got an answer. */
  | { status: "failed"; error: string; durationMs: number };

export type SendCall = (args: {
  serverId: string;
  toolName: string;
  args: JsonValue;
}) => Promise<McpResult>;

export const callKey = (serverId: string, toolName: string) =>
  JSON.stringify([serverId, toolName]);

/**
 * Runs tool calls, one at a time per tool, and keeps the last one of each. An
 * answer lands on the tool that was called, whatever is on screen by then.
 */
export class McpCaller {
  readonly #listeners = new Set<() => void>();
  #calls: ReadonlyMap<string, McpCall> = new Map();

  readonly getSnapshot = (): ReadonlyMap<string, McpCall> => this.#calls;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  readonly call = (
    send: SendCall,
    serverId: string,
    toolName: string,
    args: JsonValue,
  ): void => {
    const key = callKey(serverId, toolName);
    if (this.#calls.get(key)?.status === "calling") return;
    const startedAt = Date.now();
    this.#set(key, { status: "calling", startedAt });
    const took = () => Math.max(0, Date.now() - startedAt);
    Promise.resolve({ serverId, toolName, args })
      .then(send)
      .then(
        (result) =>
          this.#set(key, { status: "done", result, durationMs: took() }),
        (error: unknown) =>
          this.#set(key, {
            status: "failed",
            error: errorMessage(error),
            durationMs: took(),
          }),
      );
  };

  #set(key: string, call: McpCall): void {
    this.#calls = new Map(this.#calls).set(key, call);
    for (const listener of this.#listeners) listener();
  }
}

/** A result as plain text. What is not text shows as its JSON. */
export function resultText(result: McpResult): string {
  const parts = (result.content ?? []).map((part) =>
    part.type === "text" && typeof part.text === "string"
      ? part.text
      : formatJson(part as JsonValue),
  );
  if (parts.length === 0 && result.structuredContent !== undefined) {
    parts.push(formatJson(result.structuredContent));
  }
  return parts.join("\n\n");
}
