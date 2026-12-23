import {
  choiceText,
  typeWords,
  type ApiOperation,
  type ApiParameter,
  type ApiSchema,
} from "./api";
import { errorMessage, plural, type JsonValue } from "./format";

/*
 * What somebody has typed so far, and the request it stands for. A draft is
 * plain JSON with one value for each field: the text of an input, the state of
 * a switch, or null for something that is left out.
 */

export type DraftValue =
  | string
  | boolean
  | null
  | readonly DraftValue[]
  | { readonly [name: string]: DraftValue };

type DraftFields = { readonly [name: string]: DraftValue };

export type RequestDraft = {
  readonly path: DraftFields;
  readonly query: DraftFields;
  readonly header: DraftFields;
  readonly cookie: DraftFields;
  readonly body: DraftValue;
  /** The body as it is written by hand, or null while the form makes it. */
  readonly json: string | null;
};

/** Where a field is: `["body", "items", 0, "sku"]`. */
export type DraftPath = readonly (string | number)[];

type Values = { readonly [name: string]: JsonValue };

/** The values of a request, by where they go. */
export type ApiCall = {
  readonly path: Values;
  readonly query: Values;
  readonly header: Values;
  readonly cookie: Values;
  /** Missing when the request has none. */
  readonly body?: JsonValue;
};

type Control =
  | "text"
  | "password"
  | "area"
  | "number"
  | "choice"
  | "switch"
  /** Anything that the others cannot express, written as JSON. */
  | "json"
  | "list"
  | "group";

function controlOf(schema: ApiSchema): Control {
  if (schema.cut) return "json";
  if (schema.choices) return schema.choices.length > 0 ? "choice" : "json";
  switch (schema.type) {
    case "string":
      if (schema.secret) return "password";
      return (schema.limits?.maxLength ?? 0) > 200 ? "area" : "text";
    case "integer":
    case "number":
      return "number";
    case "boolean":
      return "switch";
    case "array":
      return "list";
    case "object":
      return (schema.fields?.length ?? 0) > 0 ? "group" : "json";
    default:
      return "json";
  }
}

/** Whether a form can make the body. If not, it is written by hand. */
export const hasForm = ({ body }: ApiOperation): boolean =>
  body !== null &&
  (body.format === "json" || body.format === "form") &&
  controlOf(body.schema) === "group";

const isRecord = (value: unknown): value is Record<string, never> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const own = <T>(record: { readonly [name: string]: T }, name: string) =>
  Object.hasOwn(record, name) ? record[name] : undefined;

// The start of a draft

/** A value as the fields hold it, or undefined when they would change it. */
function draftOf(schema: ApiSchema, value: JsonValue): DraftValue | undefined {
  switch (controlOf(schema)) {
    case "json":
      return JSON.stringify(value, null, 2);
    case "choice": {
      const text = JSON.stringify(value);
      return schema.choices!.some((each) => JSON.stringify(each) === text)
        ? text
        : undefined;
    }
    case "switch":
      return typeof value === "boolean" ? value : undefined;
    case "number":
      return typeof value === "number" ? String(value) : undefined;
    case "list": {
      if (!Array.isArray(value)) return undefined;
      const items = value.map((each) => draftOf(schema.items!, each));
      return items.includes(undefined) ? undefined : (items as DraftValue[]);
    }
    case "group": {
      if (!isRecord(value)) return undefined;
      const fields = schema.fields!;
      if (
        Object.keys(value).some(
          (name) => !fields.some((field) => field.name === name),
        )
      ) {
        return undefined;
      }
      const entries: Array<[string, DraftValue]> = [];
      for (const field of fields) {
        const given = own<JsonValue>(value, field.name);
        const draft =
          given === undefined
            ? blank(field.schema, field.required)
            : draftOf(field.schema, given);
        if (draft === undefined) return undefined;
        entries.push([field.name, draft]);
      }
      return Object.fromEntries(entries);
    }
    default:
      // An empty input is a field that is left out, so it cannot be an empty text.
      return typeof value === "string" && value !== "" ? value : undefined;
  }
}

/** A field that nobody has filled in. Of an object, only the required ones open. */
function blank(schema: ApiSchema, required: boolean): DraftValue {
  switch (controlOf(schema)) {
    case "switch":
      return required ? false : null;
    case "list":
      return required
        ? Array.from(
            { length: Math.min(schema.limits?.minItems ?? 0, 20) },
            () => blank(schema.items!, true),
          )
        : [];
    case "group":
      return required ? fieldsOf(schema, blank) : null;
    default:
      return "";
  }
}

const fieldsOf = (
  { fields = [] }: ApiSchema,
  make: (schema: ApiSchema, required: boolean) => DraftValue,
): DraftFields =>
  Object.fromEntries(
    fields.map(({ name, schema, required }) => [name, make(schema, required)]),
  );

/** Starts with the example or the default that the document gives. */
function start(schema: ApiSchema, required: boolean): DraftValue {
  const given = schema.example ?? schema.initial;
  const draft = given === undefined ? undefined : draftOf(schema, given);
  if (draft !== undefined) return draft;
  if (controlOf(schema) === "group" && required) return fieldsOf(schema, start);
  if (controlOf(schema) === "list" && schema.items) {
    const item = start(schema.items, true);
    const isFilled =
      JSON.stringify(item) !== JSON.stringify(blank(schema.items, true));
    if (required && isFilled) return [item];
  }
  return blank(schema, required);
}

const PLACES = ["path", "query", "header", "cookie"] as const;

/** The first draft for an endpoint, with the examples of its document. */
export function startDraft(operation: ApiOperation): RequestDraft {
  const { parameters, body } = operation;
  const of = (place: ApiParameter["in"]) =>
    Object.fromEntries(
      parameters
        .filter((each) => each.in === place)
        .map(({ name, schema, required }) => [name, start(schema, required)]),
    );
  const form = hasForm(operation);
  const given = body?.schema.example ?? body?.schema.initial;
  const opened = form && body ? start(body.schema, true) : null;
  // An example that the form cannot hold is still a good one to begin with.
  const byHand =
    !form ||
    (given !== undefined && draftOf(body!.schema, given) === undefined);
  return {
    path: of("path"),
    query: of("query"),
    header: of("header"),
    cookie: of("cookie"),
    body: opened,
    json:
      body && byHand
        ? typeof given === "string" && body.format === "text"
          ? given
          : given === undefined
            ? ""
            : JSON.stringify(given, null, 2)
        : null,
  };
}

// Changes

/** The draft with another value in one place. */
export function editDraft(
  draft: RequestDraft,
  path: DraftPath,
  value: DraftValue,
): RequestDraft {
  const change = (
    current: DraftValue,
    [key, ...rest]: DraftPath,
  ): DraftValue => {
    if (key === undefined) return value;
    if (Array.isArray(current)) {
      return current.map((each: DraftValue, index) =>
        index === key ? change(each, rest) : each,
      );
    }
    if (!isRecord(current)) return current;
    return Object.fromEntries(
      Object.entries(current as DraftFields).map(([name, each]) => [
        name,
        name === key ? change(each, rest) : each,
      ]),
    );
  };
  return change(draft, path) as RequestDraft;
}

function valueAt(draft: RequestDraft, path: DraftPath): DraftValue {
  return path.reduce<DraftValue>(
    (value, key) => (value as { [key: string]: DraftValue })[key] ?? null,
    draft,
  );
}

function schemaAt(
  operation: ApiOperation,
  [place, ...path]: DraftPath,
): ApiSchema | undefined {
  let schema: ApiSchema | undefined =
    place === "body"
      ? operation.body?.schema
      : operation.parameters.find(
          (each) => each.in === place && each.name === path[0],
        )?.schema;
  for (const key of place === "body" ? path : path.slice(1)) {
    schema =
      typeof key === "number"
        ? schema?.items
        : schema?.fields?.find((field) => field.name === key)?.schema;
  }
  return schema;
}

/** Opens an object that was left out, or adds an item to a list. */
export function addToDraft(
  operation: ApiOperation,
  draft: RequestDraft,
  path: DraftPath,
): RequestDraft {
  const schema = schemaAt(operation, path);
  const value = valueAt(draft, path);
  if (!schema) return draft;
  return editDraft(
    draft,
    path,
    controlOf(schema) === "list"
      ? [...(Array.isArray(value) ? value : []), blank(schema.items!, true)]
      : start(schema, true),
  );
}

/** Takes away an item of a list. */
export function removeFromDraft(
  draft: RequestDraft,
  path: DraftPath,
): RequestDraft {
  const list = path.slice(0, -1);
  const items = valueAt(draft, list);
  return Array.isArray(items)
    ? editDraft(draft, list, items.toSpliced(path.at(-1) as number, 1))
    : draft;
}

// Reading

type Errors = Map<string, string>;
/** Names a place in a draft, for its error and its id. */
export const pathKey = (path: DraftPath): string => JSON.stringify(path);

const NUMBER = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;
const REQUIRED = "This is required.";

/** What is typed, as the JSON it stands for. Undefined is left out. */
function read(
  schema: ApiSchema,
  value: DraftValue,
  path: DraftPath,
  errors: Errors,
  required = false,
): JsonValue | undefined {
  const fail = (message: string) => void errors.set(pathKey(path), message);
  if (value === null || value === undefined) return undefined;
  switch (controlOf(schema)) {
    case "switch":
      return value === true;
    case "list": {
      if (!Array.isArray(value)) return undefined;
      // Without items it is left out, unless it has to be there.
      if (value.length === 0) return required ? [] : undefined;
      return value.flatMap((each: DraftValue, index) => {
        const at = [...path, index];
        const item = read(schema.items!, each, at, errors, true);
        if (item !== undefined) return [item];
        if (!errors.has(pathKey(at))) errors.set(pathKey(at), REQUIRED);
        return [];
      });
    }
    case "group": {
      if (!isRecord(value)) return undefined;
      return Object.fromEntries(
        schema.fields!.flatMap((field) => {
          const inner = read(
            field.schema,
            own<DraftValue>(value, field.name) ?? null,
            [...path, field.name],
            errors,
            field.required,
          );
          return inner === undefined ? [] : [[field.name, inner]];
        }),
      );
    }
    default:
  }
  const text = String(value);
  if (
    controlOf(schema) === "text" ||
    controlOf(schema) === "password" ||
    controlOf(schema) === "area"
  ) {
    return text === "" ? undefined : text;
  }
  if (text.trim() === "") return undefined;
  if (controlOf(schema) === "number") {
    const amount = Number(text);
    if (!NUMBER.test(text.trim()) || !Number.isFinite(amount)) {
      return fail(
        schema.type === "integer"
          ? "This has to be a whole number."
          : "This has to be a number.",
      );
    }
    if (Number.isInteger(amount) && !Number.isSafeInteger(amount)) {
      return fail("This number is too large to send without a change.");
    }
    return amount;
  }
  try {
    return JSON.parse(text) as JsonValue;
  } catch (error) {
    return fail(`This is not JSON. ${errorMessage(error)}`);
  }
}

const KIND: Record<string, string> = {
  string: "text",
  integer: "a whole number",
  number: "a number",
  boolean: "true or false",
  object: "an object",
  array: "a list",
};

/** What the schema says against a value. The server still has the last word. */
function check(
  schema: ApiSchema,
  value: JsonValue | undefined,
  path: DraftPath,
  errors: Errors,
): void {
  const key = pathKey(path);
  const fail = (message: string) => {
    if (!errors.has(key)) errors.set(key, message);
  };
  if (value === undefined || schema.cut) return;
  if (value === null && schema.nullable) return;
  const { type, choices, limits = {} } = schema;
  if (choices) {
    const text = JSON.stringify(value);
    if (!choices.some((each) => JSON.stringify(each) === text)) {
      fail("This is none of the values to choose from.");
    }
    return;
  }
  // Which of the alternatives is meant, only the server knows.
  if (type === "any" || type === "either") return;
  const is =
    value === null
      ? "null"
      : Array.isArray(value)
        ? "array"
        : typeof value === "number" && type === "integer"
          ? Number.isInteger(value)
            ? "integer"
            : "number"
          : typeof value;
  if (is !== type) return fail(`This has to be ${KIND[type]}.`);

  if (typeof value === "number") {
    const { minimum, maximum, above, below, multipleOf } = limits;
    if (minimum !== undefined && value < minimum) {
      fail(`This has to be ${minimum} or more.`);
    }
    if (maximum !== undefined && value > maximum) {
      fail(`This has to be ${maximum} or less.`);
    }
    if (above !== undefined && value <= above) {
      fail(`This has to be more than ${above}.`);
    }
    if (below !== undefined && value >= below) {
      fail(`This has to be less than ${below}.`);
    }
    if (multipleOf && multipleOf > 0) {
      const steps = value / multipleOf;
      if (
        Math.abs(steps - Math.round(steps)) >
        1e-9 * Math.max(1, Math.abs(steps))
      ) {
        fail(`This has to be a multiple of ${multipleOf}.`);
      }
    }
  }
  if (typeof value === "string") {
    // `pattern` is shown and not checked. It is somebody else's expression, and
    // some of them never come to an end.
    const { minLength, maxLength } = limits;
    const length = [...value].length;
    if (minLength !== undefined && length < minLength) {
      fail(`This needs at least ${plural(minLength, "character")}.`);
    }
    if (maxLength !== undefined && length > maxLength) {
      fail(`This can have at most ${plural(maxLength, "character")}.`);
    }
  }
  if (Array.isArray(value)) {
    const { minItems, maxItems } = limits;
    if (minItems !== undefined && value.length < minItems) {
      fail(`This needs at least ${plural(minItems, "item")}.`);
    }
    if (maxItems !== undefined && value.length > maxItems) {
      fail(`This can have at most ${plural(maxItems, "item")}.`);
    }
    for (const [index, each] of value.entries()) {
      check(schema.items!, each, [...path, index], errors);
    }
  } else if (isRecord(value)) {
    for (const field of schema.fields ?? []) {
      const inner = own<JsonValue>(value, field.name);
      const at = [...path, field.name];
      if (inner !== undefined) check(field.schema, inner, at, errors);
      else if (field.required && !errors.has(pathKey(at))) {
        errors.set(pathKey(at), REQUIRED);
      }
    }
  }
}

export type DraftReading = {
  /** What can be read so far. Fields with a mistake are missing. */
  call: ApiCall;
  /** What is wrong, by `pathKey`. The request can go when it is empty. */
  errors: ReadonlyMap<string, string>;
};

/** Turns a draft into a request, and says what is wrong with it. */
export function readDraft(
  operation: ApiOperation,
  draft: RequestDraft,
): DraftReading {
  const errors: Errors = new Map();
  const { body, parameters } = operation;
  const places = PLACES.map((place) => [
    place,
    Object.fromEntries(
      parameters
        .filter((each) => each.in === place)
        .flatMap(({ name, schema, required }) => {
          const path = [place, name];
          const value = read(
            schema,
            own(draft[place], name) ?? null,
            path,
            errors,
          );
          if (value === undefined) {
            if (required && !errors.has(pathKey(path))) {
              errors.set(pathKey(path), REQUIRED);
            }
            return [];
          }
          check(schema, value, path, errors);
          // It would lead to another address.
          if (place === "path" && (value === "." || value === "..")) {
            errors.set(pathKey(path), `This cannot be "${value}".`);
            return [];
          }
          return [[name, value] as const];
        }),
    ),
  ]);
  const call = Object.fromEntries(places) as Omit<ApiCall, "body">;
  if (!body || body.format === "none") return { call, errors };
  let value: JsonValue | undefined;
  if (draft.json === null) {
    const before = errors.size;
    value = read(body.schema, draft.body, ["body"], errors);
    if (!body.required && isRecord(value) && Object.keys(value).length === 0) {
      // Nothing filled in, and nothing wrong either.
      if (errors.size === before) value = undefined;
    }
  } else if (body.format === "text") {
    value = draft.json === "" ? undefined : draft.json;
  } else if (draft.json.trim() !== "") {
    try {
      value = JSON.parse(draft.json) as JsonValue;
    } catch (error) {
      errors.set(pathKey(["body"]), `This is not JSON. ${errorMessage(error)}`);
      return { call, errors };
    }
  }
  if (value === undefined) {
    if (body.required) errors.set(pathKey(["body"]), REQUIRED);
    return { call, errors };
  }
  if (body.format !== "text") check(body.schema, value, ["body"], errors);
  return { call: { ...call, body: value }, errors };
}

/** Writes the body out, to go on by hand. Fields with a mistake are missing. */
export function writeByHand(
  operation: ApiOperation,
  draft: RequestDraft,
): RequestDraft {
  const { body } = readDraft(operation, draft).call;
  // A body that is left out stays left out.
  const json = body === undefined ? "" : JSON.stringify(body, null, 2);
  return { ...draft, json };
}

/** Puts what was written by hand into the form, or says why it cannot. */
export function backToForm(
  operation: ApiOperation,
  draft: RequestDraft,
): RequestDraft | { problem: string } {
  const source = draft.json?.trim() || "{}";
  let value: JsonValue;
  try {
    value = JSON.parse(source) as JsonValue;
  } catch (error) {
    return { problem: `This is not JSON. ${errorMessage(error)}` };
  }
  const body = draftOf(operation.body!.schema, value);
  return body === undefined
    ? { problem: "The form has no fields for all of this." }
    : { ...draft, body, json: null };
}

// The form, row by row

export type FormField = {
  kind: "field";
  key: string;
  path: DraftPath;
  /** How many objects and lists it is in. */
  depth: number;
  name: string;
  /** The name with those of what it is in, `items 1 sku`. */
  label: string;
  /** The place without the numbers of the items, which other views mark. */
  mark: string;
  type: string;
  required: boolean;
  deprecated: boolean;
  description: string | null;
  control: Control;
  value: DraftValue;
  options: ReadonlyArray<{ value: string; label: string }>;
  /** The button beside it. */
  action: {
    does: "add" | "leave-out";
    says: string;
    /** The list is full. The button stays, so nobody loses their place. */
    full?: true;
  } | null;
  error: string | null;
};
/** Under the last field of an item. */
export type FormRemove = {
  kind: "remove";
  key: string;
  path: DraftPath;
  depth: number;
  says: string;
  label: string;
};
export type FormRow = FormField | FormRemove;

export type FormSection = {
  id: (typeof PLACES)[number] | "body";
  title: string;
  rows: FormRow[];
  /** The body can change between the form and JSON. */
  ways: boolean;
  /** The body as it is written by hand. */
  json: string | null;
  /** What is wrong with the whole of it. */
  error: string | null;
  note: string | null;
};

function rowsOf(
  field: { name: string; schema: ApiSchema; required: boolean },
  value: DraftValue,
  at: {
    path: DraftPath;
    depth: number;
    label: string;
    mark: string;
    /** An item of a list, which is there or not. */
    item?: boolean;
  },
  errors: ReadonlyMap<string, string>,
): FormRow[] {
  const { schema, name, required } = field;
  const { path, depth, label, mark, item = false } = at;
  const control = controlOf(schema);
  const items = control === "list" && Array.isArray(value) ? value : [];
  const leavable = !required && !item;
  const full = items.length >= (schema.limits?.maxItems ?? Infinity);
  const row: FormField = {
    kind: "field",
    key: pathKey(path),
    path,
    depth,
    name,
    label,
    mark,
    type: typeWords(schema),
    required: required && !item,
    deprecated: schema.deprecated === true,
    description: schema.description ?? null,
    control,
    value,
    options:
      control === "choice"
        ? schema.choices!.map((each) => ({
            value: JSON.stringify(each),
            label: choiceText(each),
          }))
        : [],
    action:
      control === "list"
        ? {
            does: "add",
            says: items.length > 0 ? "Add another" : "Add",
            ...(full ? { full } : {}),
          }
        : (control === "group" || control === "switch") && leavable
          ? value === null
            ? { does: "add", says: control === "switch" ? "Left out" : "Add" }
            : { does: "leave-out", says: "Leave out" }
          : null,
    error: errors.get(pathKey(path)) ?? null,
  };
  if (control === "group" && isRecord(value)) {
    return [row, ...groupRows(schema, value, at, errors)];
  }
  const least = schema.limits?.minItems ?? 0;
  return [
    row,
    ...items.flatMap((each: DraftValue, index): FormRow[] => {
      const inner = schema.items!;
      const place = {
        path: [...path, index],
        depth,
        label: `${label} ${index + 1}`,
        mark,
      };
      const rows =
        controlOf(inner) === "group" && isRecord(each)
          ? groupRows(inner, each, place, errors)
          : rowsOf(
              { name: `${name} ${index + 1}`, schema: inner, required: true },
              each,
              { ...place, depth: depth + 1, item: true },
              errors,
            );
      return items.length <= least
        ? rows
        : [
            ...rows,
            {
              kind: "remove",
              key: `${pathKey(place.path)} remove`,
              path: place.path,
              depth: depth + 1,
              says: `Remove item ${index + 1}`,
              label: `Remove item ${index + 1} of ${label}`,
            },
          ];
    }),
  ];
}

const groupRows = (
  { fields = [] }: ApiSchema,
  value: DraftFields,
  at: { path: DraftPath; depth: number; label: string; mark: string },
  errors: ReadonlyMap<string, string>,
): FormRow[] =>
  fields.flatMap((field) =>
    rowsOf(
      field,
      own(value, field.name) ?? null,
      {
        path: [...at.path, field.name],
        depth: at.depth + 1,
        label: at.label ? `${at.label} ${field.name}` : field.name,
        mark: at.mark ? `${at.mark}.${field.name}` : field.name,
      },
      errors,
    ),
  );

const TITLES = {
  path: "Path",
  query: "Query",
  header: "Headers",
  cookie: "Cookies",
};

/** Everything a form shows, in order. Empty sections are left out. */
export function formSections(
  operation: ApiOperation,
  draft: RequestDraft,
  errors: ReadonlyMap<string, string>,
): FormSection[] {
  const { body, parameters } = operation;
  const sections = PLACES.map((place): FormSection => ({
    id: place,
    title: TITLES[place],
    rows: parameters
      .filter((each) => each.in === place)
      .flatMap((each) =>
        rowsOf(
          each,
          own(draft[place], each.name) ?? null,
          {
            path: [place, each.name],
            depth: 0,
            label: each.name,
            mark: each.name,
          },
          errors,
        ),
      ),
    ways: false,
    json: null,
    error: null,
    note: null,
  })).filter((section) => section.rows.length > 0);
  if (!body) return sections;
  const form = hasForm(operation);
  const byHand = draft.json !== null && body.format !== "none";
  return [
    ...sections,
    {
      id: "body",
      title: "Body",
      rows:
        byHand || !form
          ? []
          : groupRows(
              body.schema,
              isRecord(draft.body) ? draft.body : {},
              { path: ["body"], depth: -1, label: "", mark: "" },
              errors,
            ),
      ways: form,
      json: byHand ? draft.json : null,
      error: byHand
        ? handError(errors)
        : (errors.get(pathKey(["body"])) ?? null),
      note:
        body.format === "none"
          ? `This endpoint takes ${body.type}, which a form cannot make. Send it from your own code.`
          : byHand && !form && body.format === "json"
            ? "A form cannot show this body, so write it as JSON."
            : (body.description ?? null),
    },
  ];
}

/** The first mistake in a body that is written by hand, with its place. */
function handError(errors: ReadonlyMap<string, string>): string | null {
  for (const [key, message] of errors) {
    const [place, ...path] = JSON.parse(key) as DraftPath;
    if (place !== "body") continue;
    const words = path.map((each) =>
      typeof each === "number" ? each + 1 : each,
    );
    return words.length > 0 ? `${words.join(" ")}: ${message}` : message;
  }
  return null;
}

/** What the input of a row is called, after the name of the form. */
export const inputId = (section: FormSection, index?: number): string =>
  index === undefined ? section.id : `${section.id}-${index}`;

/** The button of the list that an item is in, to go there when the item goes. */
export function listOf(section: FormSection, item: DraftPath): string {
  const key = pathKey(item.slice(0, -1));
  return inputId(
    section,
    section.rows.findIndex((row) => row.key === key),
  );
}

/** The first input with something wrong in it, to go there. */
export function firstWrong(sections: readonly FormSection[]): string | null {
  for (const section of sections) {
    if (section.json !== null && section.error) return inputId(section);
    const index = section.rows.findIndex(
      (row) => row.kind === "field" && row.error !== null,
    );
    if (index >= 0) return inputId(section, index);
  }
  return null;
}
