import type { JsonValue } from "./format";

/*
 * Reads an OpenAPI 3 document into plain data. A document can leave out any
 * part of the specification or get it wrong, so nothing in it is taken for
 * granted. A `$ref` is followed inside the document only, and never fetched.
 */

/** One call that the API takes, as a list shows it. */
export type ApiEndpoint = {
  /** The method and the path, `POST /orders`. */
  id: string;
  method: string;
  path: string;
  title: string;
  deprecated: boolean;
};

/** Endpoints under one tag. Those without a tag come last, with no title. */
export type ApiGroup = { title: string; endpoints: ApiEndpoint[] };

export type ApiLimits = {
  minimum?: number;
  maximum?: number;
  /** More than this, and not the number itself. */
  above?: number;
  below?: number;
  multipleOf?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  minItems?: number;
  maxItems?: number;
};

/** What a value has to be. Plain data, with every `$ref` followed. */
export type ApiSchema = {
  type:
    | "string"
    | "integer"
    | "number"
    | "boolean"
    | "object"
    | "array"
    /** One of `alternatives`. */
    | "either"
    | "any";
  /** What the document calls it, such as `Order`. */
  name?: string;
  description?: string;
  format?: string;
  nullable?: true;
  deprecated?: true;
  /** It is a password or a key, so it is never shown. */
  secret?: true;
  /** The only values it can have. */
  choices?: JsonValue[];
  initial?: JsonValue;
  example?: JsonValue;
  limits?: ApiLimits;
  /** Of an object. */
  fields?: ApiField[];
  /** What other names of an object hold. */
  others?: ApiSchema;
  /** Of an array. */
  items?: ApiSchema;
  alternatives?: ApiSchema[];
  /** `loop`: it contains itself, and is not opened again. `size`: it is too large to read all of it. */
  cut?: "loop" | "size";
};
export type ApiField = { name: string; required: boolean; schema: ApiSchema };

export type ApiParameter = ApiField & {
  in: "path" | "query" | "header" | "cookie";
  /** How a list or an object is written in the address. */
  style: "form" | "spaceDelimited" | "pipeDelimited" | "deepObject" | "json";
  /** Each value gets a pair of its own. */
  explode: boolean;
};

/** Something that proves who is calling. Only its name is known here. */
export type ApiSecret = {
  in: "query" | "header" | "cookie";
  name: string;
  /** What comes before it, `Bearer `. */
  prefix: string;
  /** What stands for it in a code sample, in words. */
  words: string;
};

export type ApiBody = {
  type: string;
  required: boolean;
  description?: string;
  /** `text` is written by hand, and `none` cannot be. */
  format: "json" | "form" | "text" | "none";
  schema: ApiSchema;
};

export type ApiAnswer = {
  /** `200`, `4XX` or `default`. */
  status: string;
  description?: string;
  /** Null when it has no body, or none that the document describes. */
  schema: ApiSchema | null;
};

/** One endpoint with everything a form, a sample and a reference need. */
export type ApiOperation = ApiEndpoint & {
  description?: string;
  /** The address of the API, without a slash at the end. */
  server: string;
  parameters: ApiParameter[];
  body: ApiBody | null;
  secrets: ApiSecret[];
  answers: ApiAnswer[];
};

type Obj = { readonly [key: string]: unknown };
const isObject = (value: unknown): value is Obj =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const own = (object: Obj, key: string): unknown =>
  Object.hasOwn(object, key) ? object[key] : undefined;
const ownObject = (object: Obj, key: string): Obj => {
  const value = own(object, key);
  return isObject(value) ? value : {};
};
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const text = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() ? value.trim() : undefined;
/** The fields that say something, and `{}` for the rest. */
const known = <T extends object>(fields: {
  [K in keyof T]: T[K] | undefined;
}) =>
  Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined),
  ) as T;

// References

function pointAt(document: Obj, ref: string): unknown {
  if (!ref.startsWith("#/")) return undefined;
  let current: unknown = document;
  for (const part of ref.slice(2).split("/")) {
    if (typeof current !== "object" || current === null) return undefined;
    let key = part;
    try {
      key = decodeURIComponent(part);
    } catch {
      // It is taken as it is written.
    }
    current = own(
      current as Obj,
      key.replaceAll("~1", "/").replaceAll("~0", "~"),
    );
  }
  return current;
}

/** Follows references up to something that is none. */
function follow(
  document: Obj,
  value: unknown,
): { value: unknown; ref: string | null } {
  const seen = new Set<string>();
  let ref: string | null = null;
  while (isObject(value) && typeof own(value, "$ref") === "string") {
    ref = own(value, "$ref") as string;
    if (seen.has(ref)) return { value: undefined, ref };
    seen.add(ref);
    value = pointAt(document, ref);
  }
  return { value, ref };
}

const lastOf = (ref: string) => {
  const last = ref.split("/").at(-1)!;
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
};

// Schemas

/** Shared parts are read once for each use, which can multiply without end. */
const MOST_PARTS = 2000;
const DEEPEST = 12;

const SECRET_NAME =
  /pass(word|phrase|code)|secret|credential|api[-_ ]?key|(access|auth|refresh|bearer)[-_ ]?token/i;

const LIMITS = [
  ["minimum", "minimum"],
  ["maximum", "maximum"],
  ["exclusiveMinimum", "above"],
  ["exclusiveMaximum", "below"],
  ["multipleOf", "multipleOf"],
  ["minLength", "minLength"],
  ["maxLength", "maxLength"],
  ["minItems", "minItems"],
  ["maxItems", "maxItems"],
] as const;

function limitsOf(schema: Obj): ApiLimits | undefined {
  const limits: ApiLimits = {};
  for (const [key, name] of LIMITS) {
    const value = own(schema, key);
    if (typeof value === "number" && Number.isFinite(value)) {
      limits[name] = value;
    }
  }
  // OpenAPI 3.0 says with a flag that the limit itself is out.
  if (own(schema, "exclusiveMinimum") === true) {
    if (limits.minimum !== undefined) limits.above = limits.minimum;
    delete limits.minimum;
  }
  if (own(schema, "exclusiveMaximum") === true) {
    if (limits.maximum !== undefined) limits.below = limits.maximum;
    delete limits.maximum;
  }
  const pattern = text(own(schema, "pattern"));
  if (pattern !== undefined) limits.pattern = pattern;
  return Object.keys(limits).length > 0 ? limits : undefined;
}

const KINDS = ["string", "integer", "number", "boolean", "object", "array"];

type Reader = {
  document: Obj;
  /** Parts that it may still read. */
  left: number;
  /** Fields with this flag are for the other side only. */
  hides: "readOnly" | "writeOnly" | null;
};

/** An `allOf` as one schema. Fields add up, and the schema's own words win. */
function merge(reader: Reader, schema: Obj, seen: ReadonlySet<string>): Obj {
  const parts = list(own(schema, "allOf"));
  if (parts.length === 0) return schema;
  const { allOf: _, ...rest } = schema;
  const properties: Array<[string, unknown]> = [];
  const required: unknown[] = [];
  let merged: Obj = {};
  for (const part of parts) {
    if (--reader.left < 0) break;
    const { value, ref } = follow(reader.document, part);
    if (!isObject(value) || (ref !== null && seen.has(ref))) continue;
    const flat = merge(
      reader,
      value,
      ref === null ? seen : new Set([...seen, ref]),
    );
    properties.push(...Object.entries(ownObject(flat, "properties")));
    required.push(...list(own(flat, "required")));
    // The name of one part is not the name of the whole.
    const { title: _title, ...others } = flat;
    merged = { ...merged, ...others };
  }
  properties.push(...Object.entries(ownObject(rest, "properties")));
  required.push(...list(own(rest, "required")));
  return {
    ...merged,
    ...rest,
    ...(properties.length > 0
      ? { properties: Object.fromEntries(properties) }
      : {}),
    required,
  };
}

function schemaFrom(
  reader: Reader,
  source: unknown,
  seen: ReadonlySet<string>,
  depth: number,
): ApiSchema {
  const { value, ref } = follow(reader.document, source);
  const name = ref === null ? undefined : lastOf(ref);
  // `true` takes anything, and so does a schema that is not there.
  if (!isObject(value)) return known<ApiSchema>({ type: "any", name });
  if (ref !== null && seen.has(ref)) {
    return known<ApiSchema>({ type: "any", name, cut: "loop" });
  }
  if (--reader.left < 0 || depth > DEEPEST) {
    return known<ApiSchema>({ type: "any", name, cut: "size" });
  }
  const below = ref === null ? seen : new Set([...seen, ref]);
  const schema = merge(reader, value, below);
  const read = (part: unknown) => schemaFrom(reader, part, below, depth + 1);

  const type = own(schema, "type");
  const types = Array.isArray(type) ? type : [type];
  const kinds = types.filter((each): each is ApiSchema["type"] =>
    KINDS.includes(each as string),
  );
  const constant = own(schema, "const");
  const given = own(schema, "enum");
  const listed =
    constant !== undefined ? [constant] : Array.isArray(given) ? given : null;
  const examples = own(schema, "examples");
  const base = known<Omit<ApiSchema, "type">>({
    name: name ?? text(own(schema, "title")),
    description: text(own(schema, "description")),
    format: text(own(schema, "format")),
    nullable:
      own(schema, "nullable") === true ||
      types.includes("null") ||
      listed?.includes(null) === true ||
      undefined,
    deprecated: own(schema, "deprecated") === true || undefined,
    secret: own(schema, "format") === "password" || undefined,
    // Null is a choice of its own, and `nullable` says so.
    choices: listed?.filter((each) => each !== null) as JsonValue[] | undefined,
    initial: own(schema, "default") as JsonValue | undefined,
    example: (own(schema, "example") ??
      (Array.isArray(examples) ? examples[0] : undefined)) as
      | JsonValue
      | undefined,
    limits: limitsOf(schema),
  });

  const every = [...list(own(schema, "oneOf")), ...list(own(schema, "anyOf"))];
  // Several types without a list of schemas are alternatives as well.
  const either =
    every.length > 0
      ? every
      : kinds.length > 1
        ? kinds.map((kind) => ({ ...schema, type: kind }))
        : [];
  if (either.length > 0) {
    const isNull = (each: unknown) =>
      isObject(each) && own(each, "type") === "null";
    const real = either.filter((each) => !isNull(each));
    const nullable =
      real.length < either.length ? ({ nullable: true } as const) : {};
    // What stands beside the alternatives holds for each of them.
    const { oneOf: _one, anyOf: _any, title: _title, ...shared } = schema;
    const open = every.length > 0 && own(shared, "properties") !== undefined;
    if (real.length === 1) {
      const { ref: from } = follow(reader.document, real[0]);
      const alone = read(open ? { allOf: [shared, real[0]] } : real[0]);
      const called = open && from !== null ? { name: lastOf(from) } : {};
      return { ...alone, ...called, ...base, ...nullable };
    }
    return {
      ...base,
      ...nullable,
      type: "either",
      alternatives: real.map((each) => {
        const { ref: from } = follow(reader.document, each);
        const inner = read(open ? { allOf: [shared, each] } : each);
        return from === null ? inner : { ...inner, name: lastOf(from) };
      }),
    };
  }

  const kind =
    kinds[0] ??
    (own(schema, "properties") !== undefined ||
    own(schema, "additionalProperties") !== undefined
      ? "object"
      : own(schema, "items") !== undefined
        ? "array"
        : "any");
  if (kind === "array") {
    return { ...base, type: kind, items: read(own(schema, "items")) };
  }
  if (kind !== "object") return { ...base, type: kind };
  const required = new Set(list(own(schema, "required")));
  const others = own(schema, "additionalProperties");
  const fields = Object.entries(ownObject(schema, "properties")).flatMap(
    ([field, part]): ApiField[] => {
      const { value: written } = follow(reader.document, part);
      const { hides } = reader;
      if (hides && isObject(written) && own(written, hides) === true) return [];
      const inner = read(part);
      const secret = inner.type === "string" && SECRET_NAME.test(field);
      return [
        {
          name: field,
          required: required.has(field),
          schema: secret ? { ...inner, secret } : inner,
        },
      ];
    },
  );
  return {
    ...base,
    type: kind,
    fields,
    ...(others === true || isObject(others) ? { others: read(others) } : {}),
  };
}

/**
 * Reads one schema, with the references it has into the document. `side` leaves
 * out what the other side writes, such as an id that the server makes.
 */
export const readSchema = (
  document: unknown,
  schema: unknown,
  side?: "request" | "answer",
): ApiSchema =>
  schemaFrom(
    {
      document: isObject(document) ? document : {},
      left: MOST_PARTS,
      hides:
        side === "request"
          ? "readOnly"
          : side === "answer"
            ? "writeOnly"
            : null,
    },
    schema,
    new Set(),
    0,
  );

// Endpoints

const METHODS = [
  "get",
  "post",
  "put",
  "patch",
  "delete",
  "head",
  "options",
  "trace",
];

/** `orders.listAll` as "List all", for an endpoint without a summary. */
function wordsOf(id: string): string {
  const words = id
    .slice(id.lastIndexOf(".") + 1)
    .replaceAll(/([a-z\d])([A-Z])/g, "$1 $2")
    .replaceAll(/[-_\s]+/g, " ")
    .trim()
    .toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function endpointOf(path: string, method: string, item: Obj, call: Obj) {
  const id = text(own(call, "operationId"));
  return {
    id: `${method.toUpperCase()} ${path}`,
    method: method.toUpperCase(),
    path,
    title:
      text(own(call, "summary")) ??
      text(own(item, "summary")) ??
      ((id && wordsOf(id)) || path),
    deprecated: own(call, "deprecated") === true,
  } satisfies ApiEndpoint;
}

/** The endpoints of a document by their first tag, in the document's order. */
export function readEndpoints(document: unknown): ApiGroup[] {
  if (!isObject(document)) return [];
  const groups = new Map<string, ApiEndpoint[]>();
  for (const tag of list(own(document, "tags"))) {
    const title = isObject(tag) ? text(own(tag, "name")) : undefined;
    if (title) groups.set(title, []);
  }
  const loose: ApiEndpoint[] = [];
  for (const [path, value] of Object.entries(ownObject(document, "paths"))) {
    const item = follow(document, value).value;
    if (!isObject(item)) continue;
    for (const [method, call] of Object.entries(item)) {
      if (!METHODS.includes(method) || !isObject(call)) continue;
      const endpoint = endpointOf(path, method, item, call);
      const title = text(list(own(call, "tags"))[0]);
      if (!title) loose.push(endpoint);
      else if (groups.has(title)) groups.get(title)!.push(endpoint);
      else groups.set(title, [endpoint]);
    }
  }
  if (loose.length > 0) groups.set("", loose);
  return [...groups]
    .filter(([, endpoints]) => endpoints.length > 0)
    .map(([title, endpoints]) => ({ title, endpoints }));
}

/** An address that can start a request, or nothing. */
export const cleanServer = (address: string): string =>
  /^(https?:\/\/|\/(?!\/))/i.test(address) ? address.replace(/\/+$/, "") : "";

function serverOf(...places: Obj[]): string {
  for (const place of places) {
    for (const server of list(own(place, "servers"))) {
      if (!isObject(server)) continue;
      const variables = ownObject(server, "variables");
      const address = text(own(server, "url"))?.replaceAll(
        /\{([^{}]+)\}/g,
        (whole, name: string) =>
          text(own(ownObject(variables, name), "default")) ?? whole,
      );
      const usable = address ? cleanServer(address) : "";
      if (usable) return usable;
    }
  }
  return "";
}

/** Names that can stand in a header without breaking out of it. */
const isHeaderName = (name: string) => /^[\w.-]+$/.test(name);

const PLACES = ["path", "query", "header", "cookie"];
const STYLES = ["form", "spaceDelimited", "pipeDelimited", "deepObject"];

function parametersOf(document: Obj, item: Obj, call: Obj): ApiParameter[] {
  const found = new Map<string, ApiParameter>();
  // Those of the endpoint come last, and win.
  for (const source of [
    ...list(own(item, "parameters")),
    ...list(own(call, "parameters")),
  ]) {
    const value = follow(document, source).value;
    if (!isObject(value)) continue;
    const name = text(own(value, "name"));
    const place = own(value, "in") as ApiParameter["in"];
    if (!name || !PLACES.includes(place)) continue;
    if (place === "header") {
      // The specification says to ignore the three.
      if (/^(accept|content-type|authorization)$/i.test(name)) continue;
      if (!isHeaderName(name)) continue;
    }
    const media = Object.values(ownObject(value, "content"))[0];
    const written = own(value, "style");
    const style = media
      ? "json"
      : STYLES.includes(written as string)
        ? (written as ApiParameter["style"])
        : "form";
    const schema = readSchema(
      document,
      isObject(media) ? own(media, "schema") : own(value, "schema"),
      "request",
    );
    const explode = own(value, "explode");
    found.set(`${place} ${name}`, {
      name,
      in: place,
      required: own(value, "required") === true || place === "path",
      style,
      explode: typeof explode === "boolean" ? explode : style === "form",
      schema: {
        ...schema,
        ...known<Partial<ApiSchema>>({
          description: text(own(value, "description")),
          example: own(value, "example") as JsonValue | undefined,
          deprecated: own(value, "deprecated") === true || undefined,
          secret: SECRET_NAME.test(name) || undefined,
        }),
      },
    });
  }
  return [...found.values()];
}

const isJson = (type: string) => /^[^;]*[/+]json\s*(;|$)/i.test(type);

/** The first body that a form can make, or else the first of all. */
function bodyOf(document: Obj, call: Obj): ApiBody | null {
  const body = follow(document, own(call, "requestBody")).value;
  if (!isObject(body)) return null;
  const media = Object.entries(ownObject(body, "content"));
  const pick = (fits: (type: string) => boolean) =>
    media.find(([type]) => fits(type));
  const isForm = (type: string) =>
    type.toLowerCase().startsWith("application/x-www-form-urlencoded");
  const [type, value] = pick(isJson) ?? pick(isForm) ?? media[0] ?? [];
  // The type goes into a header.
  if (type === undefined || !/^[\w.+*-]+\/[\w.+*; ="-]+$/.test(type)) {
    return null;
  }
  const content = isObject(value) ? value : {};
  const schema = readSchema(document, own(content, "schema"), "request");
  const examples = Object.values(ownObject(content, "examples"));
  const [first] = examples.map((each) => follow(document, each).value);
  const example = (own(content, "example") ??
    (isObject(first) ? own(first, "value") : undefined)) as
    | JsonValue
    | undefined;
  return {
    ...known<{ description: string }>({
      description: text(own(body, "description")),
    }),
    type,
    required: own(body, "required") === true,
    format: isJson(type)
      ? "json"
      : isForm(type)
        ? "form"
        : /^text\/|xml/i.test(type)
          ? "text"
          : "none",
    schema: example === undefined ? schema : { ...schema, example },
  };
}

function secretsOf(document: Obj, call: Obj): ApiSecret[] {
  const needs = own(call, "security") ?? own(document, "security");
  // The first way in is enough. An empty one means that nobody is asked.
  const way = list(needs)[0];
  if (!isObject(way)) return [];
  const schemes = ownObject(
    ownObject(document, "components"),
    "securitySchemes",
  );
  return Object.keys(way).flatMap((key): ApiSecret[] => {
    const scheme = follow(document, own(schemes, key)).value;
    if (!isObject(scheme)) return [];
    const type = own(scheme, "type");
    const header = { in: "header", name: "Authorization" } as const;
    if (type === "apiKey") {
      const name = text(own(scheme, "name"));
      const place = own(scheme, "in");
      return name &&
        isHeaderName(name) &&
        (place === "query" || place === "header" || place === "cookie")
        ? [{ in: place, name, prefix: "", words: "api key" }]
        : [];
    }
    if (String(own(scheme, "scheme")).toLowerCase() === "basic") {
      return [{ ...header, prefix: "Basic ", words: "credentials" }];
    }
    return type === "http" || type === "oauth2" || type === "openIdConnect"
      ? [{ ...header, prefix: "Bearer ", words: "token" }]
      : [];
  });
}

function answersOf(document: Obj, call: Obj): ApiAnswer[] {
  return Object.entries(ownObject(call, "responses")).map(([status, value]) => {
    const answer = follow(document, value).value;
    const media = Object.entries(
      isObject(answer) ? ownObject(answer, "content") : {},
    );
    const [, content] = media.find(([type]) => isJson(type)) ?? media[0] ?? [];
    return {
      status,
      ...known<{ description: string }>({
        description: isObject(answer)
          ? text(own(answer, "description"))
          : undefined,
      }),
      schema: isObject(content)
        ? readSchema(document, own(content, "schema"), "answer")
        : null,
    };
  });
}

/** One endpoint in full, by its id, or null when the document has no such one. */
export function readOperation(
  document: unknown,
  id: string,
): ApiOperation | null {
  if (!isObject(document)) return null;
  const at = id.indexOf(" ");
  const method = id.slice(0, at).toLowerCase();
  const path = id.slice(at + 1);
  const item = follow(document, own(ownObject(document, "paths"), path)).value;
  if (!METHODS.includes(method) || !isObject(item)) return null;
  const call = own(item, method);
  if (!isObject(call)) return null;
  return {
    ...endpointOf(path, method, item, call),
    ...known<{ description: string }>({
      description:
        text(own(call, "description")) ?? text(own(item, "description")),
    }),
    server: serverOf(call, item, document),
    parameters: parametersOf(document, item, call),
    // A browser does not send one with these.
    body: method === "get" || method === "head" ? null : bodyOf(document, call),
    secrets: secretsOf(document, call),
    answers: answersOf(document, call),
  };
}

/** What a value has to be, in a few words: `integer`, `string date-time` or `EUR, USD`. */
export function typeWords(schema: ApiSchema): string {
  const { type, choices, format, items, name, alternatives = [] } = schema;
  if (choices && choices.length > 0) {
    const words = choices.slice(0, 4).map((each) => choiceText(each));
    const more = choices.length - words.length;
    return `${words.join(", ")}${more > 0 ? ` and ${more} more` : ""}`;
  }
  if (type === "either") return `one of ${alternatives.length}`;
  if (type === "array") {
    return items && !["object", "either", "any"].includes(items.type)
      ? `array of ${typeWords(items)}`
      : "array";
  }
  if (type === "any") return name ?? "any";
  return format ? `${type} ${format}` : type;
}

/** One of the values to choose from, as text. */
export const choiceText = (value: JsonValue): string =>
  value === ""
    ? "(empty)"
    : typeof value === "string"
      ? value
      : JSON.stringify(value);
