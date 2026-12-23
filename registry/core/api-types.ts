import {
  typeWords,
  type ApiField,
  type ApiLimits,
  type ApiOperation,
  type ApiSchema,
} from "./api";
import { quoteJson, revealHidden, type JsonValue } from "./format";

/*
 * Writes a schema as a type to paste: for TypeScript alone, or for a library
 * that also checks values. Every text of the document is untrusted, so it only
 * gets into a string, a comment or a name after it is made safe for it.
 */

export type TypeKind = "typescript" | "zod" | "effect" | "typebox";

export const TYPE_KINDS: Array<{ value: TypeKind; label: string }> = [
  { value: "typescript", label: "TypeScript" },
  { value: "zod", label: "Zod" },
  { value: "effect", label: "Effect Schema" },
  { value: "typebox", label: "TypeBox" },
];

/** A schema with what to call its type. */
export type NamedSchema = { name: string; schema: ApiSchema };

type Plain = string | number | boolean;
type Writer = {
  /** What the code needs, before all of it. */
  head: string;
  unknown: string;
  never: string;
  null: string;
  boolean: string;
  string: (limits: ApiLimits) => string;
  number: (limits: ApiLimits, isWhole: boolean) => string;
  choices: (values: Plain[]) => string;
  array: (items: string, limits: ApiLimits) => string;
  /** An object with any names, which all hold the same. */
  record: (values: string) => string;
  /** `fields` are whole lines. When it is open, it can have other names too. */
  object: (fields: string, isOpen: boolean, indent: string) => string;
  field: (key: string, code: string, isRequired: boolean) => string;
  union: (all: string[]) => string;
  nullable: (code: string) => string;
  declare: (name: string, code: string) => string;
};

const literal = (value: Plain) =>
  typeof value === "string" ? quoteJson(value) : String(value);
const literals = (values: Plain[]) => values.map(literal).join(", ");

// Limits

const isSize = (value: number | undefined): value is number =>
  Number.isSafeInteger(value) && value! >= 0;

/** The parts of the limits that code can check. */
function checked({ pattern, multipleOf, ...limits }: ApiLimits) {
  const sizes = Object.fromEntries(
    (["minLength", "maxLength", "minItems", "maxItems"] as const).map(
      (name) => [name, isSize(limits[name]) ? limits[name] : undefined],
    ),
  ) as Pick<ApiLimits, "minLength" | "maxLength" | "minItems" | "maxItems">;
  return {
    ...limits,
    ...sizes,
    multipleOf: multipleOf && multipleOf > 0 ? multipleOf : undefined,
    pattern: pattern === undefined ? null : patternOf(pattern),
  };
}

function patternOf(text: string): { code: string; isUnicode: boolean } | null {
  // A pattern can be from a language that has others.
  for (const flags of ["u", ""]) {
    try {
      const { source } = new RegExp(text, flags);
      const isSeen =
        revealHidden(source) === source && !/\p{Surrogate}/u.test(source);
      return {
        code: isSeen
          ? `/${source}/${flags}`
          : `new RegExp(${quoteJson(text)}, "${flags}")`,
        isUnicode: flags === "u",
      };
    } catch {
      // The next one may read it.
    }
  }
  return null;
}

/** `name(value)` for each value that is there. */
const calls = (
  all: ReadonlyArray<readonly [name: string, value: unknown]>,
  before = "",
) =>
  all
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([name, value]) => `${before}${name}(${String(value)})`);
const effectChecks = (code: string, checks: string[]) =>
  checks.length > 0 ? `${code}.check(${checks.join(", ")})` : code;
/** `{ minimum: 1 }`, or nothing. */
const options = (all: ReadonlyArray<readonly [name: string, value: unknown]>) =>
  all
    .filter(([, value]) => value !== undefined && value !== null)
    .map(([name, value]) => `${name}: ${String(value)}`)
    .join(", ")
    .replace(/^(?=.)[^]*$/, "{ $& }");

/** The length in characters, where Effect would count an emoji as two. */
function lengthPatterns(min: number | undefined, max: number | undefined) {
  if (min === undefined && max === undefined) return [];
  const isOne = min === undefined || max === undefined || min <= max;
  return (
    isOne
      ? [[min ?? 0, max ?? ""]]
      : [
          [min, ""],
          [0, max],
        ]
  ).map(
    ([from, to]) =>
      `Schema.isPattern(/^[^]{${from === to ? to : `${from},${to}`}}$/u)`,
  );
}

// Each kind

const block = (open: string, fields: string, indent: string, close: string) =>
  `${open}{\n${fields}${indent}}${close}`;

const WRITERS: Record<TypeKind, Writer> = {
  typescript: {
    head: "",
    unknown: "unknown",
    never: "never",
    null: "null",
    boolean: "boolean",
    string: () => "string",
    number: () => "number",
    choices: (values) => values.map(literal).join(" | "),
    array: (items) => (/^\w+$/.test(items) ? `${items}[]` : `Array<${items}>`),
    record: (values) => `{ [name: string]: ${values} }`,
    object: (fields, isOpen, indent) =>
      block(
        "",
        `${fields}${isOpen ? `${indent}  [name: string]: unknown;\n` : ""}`,
        indent,
        "",
      ),
    field: (key, code, isRequired) =>
      `${key}${isRequired ? "" : "?"}: ${code};`,
    union: (all) => all.join(" | "),
    nullable: (code) => `${code} | null`,
    declare: (name, code) => `export type ${name} = ${code};`,
  },
  zod: {
    head: 'import { z } from "zod";\n\n',
    unknown: "z.unknown()",
    never: "z.never()",
    null: "z.null()",
    boolean: "z.boolean()",
    string: (limits) => {
      const { minLength, maxLength, pattern } = checked(limits);
      return `z.string()${calls(
        [
          ["min", minLength],
          ["max", maxLength],
          ["regex", pattern?.code],
        ],
        ".",
      ).join("")}`;
    },
    number: (limits, isWhole) => {
      const { minimum, maximum, above, below, multipleOf } = checked(limits);
      return `z.${isWhole ? "int" : "number"}()${calls(
        [
          ["min", minimum],
          ["max", maximum],
          ["gt", above],
          ["lt", below],
          ["multipleOf", multipleOf],
        ],
        ".",
      ).join("")}`;
    },
    choices: (values) =>
      values.length === 1
        ? `z.literal(${literal(values[0]!)})`
        : values.every((each) => typeof each === "string")
          ? `z.enum([${literals(values)}])`
          : `z.literal([${literals(values)}])`,
    array: (items, limits) => {
      const { minItems, maxItems } = checked(limits);
      return `z.array(${items})${calls(
        [
          ["min", minItems],
          ["max", maxItems],
        ],
        ".",
      ).join("")}`;
    },
    record: (values) => `z.record(z.string(), ${values})`,
    object: (fields, isOpen, indent) =>
      block(isOpen ? "z.looseObject(" : "z.object(", fields, indent, ")"),
    field: (key, code, isRequired) =>
      `${key}: ${code}${isRequired ? "" : ".optional()"},`,
    union: (all) => `z.union([${all.join(", ")}])`,
    nullable: (code) => `${code}.nullable()`,
    declare: (name, code) =>
      `export const ${name} = ${code};\nexport type ${name} = z.infer<typeof ${name}>;`,
  },
  effect: {
    head: 'import { Schema } from "effect";\n\n',
    unknown: "Schema.Unknown",
    never: "Schema.Never",
    null: "Schema.Null",
    boolean: "Schema.Boolean",
    string: (limits) => {
      const { minLength, maxLength, pattern } = checked(limits);
      return effectChecks("Schema.String", [
        ...lengthPatterns(minLength, maxLength),
        ...calls([["Schema.isPattern", pattern?.code]]),
      ]);
    },
    number: (limits, isWhole) => {
      const { minimum, maximum, above, below, multipleOf } = checked(limits);
      return effectChecks(
        isWhole ? "Schema.Int" : "Schema.Finite",
        calls([
          ["Schema.isGreaterThanOrEqualTo", minimum],
          ["Schema.isLessThanOrEqualTo", maximum],
          ["Schema.isGreaterThan", above],
          ["Schema.isLessThan", below],
          ["Schema.isMultipleOf", multipleOf],
        ]),
      );
    },
    choices: (values) =>
      values.length === 1
        ? `Schema.Literal(${literal(values[0]!)})`
        : `Schema.Literals([${literals(values)}])`,
    array: (items, limits) => {
      const { minItems, maxItems } = checked(limits);
      return effectChecks(
        `Schema.Array(${items})`,
        calls([
          ["Schema.isMinLength", minItems],
          ["Schema.isMaxLength", maxItems],
        ]),
      );
    },
    record: (values) => `Schema.Record(Schema.String, ${values})`,
    object: (fields, isOpen, indent) =>
      isOpen
        ? block(
            "Schema.StructWithRest(Schema.Struct(",
            fields,
            indent,
            "), [Schema.Record(Schema.String, Schema.Unknown)])",
          )
        : block("Schema.Struct(", fields, indent, ")"),
    field: (key, code, isRequired) =>
      `${key}: ${isRequired ? code : `Schema.optional(${code})`},`,
    union: (all) => `Schema.Union([${all.join(", ")}])`,
    nullable: (code) => `Schema.NullOr(${code})`,
    declare: (name, code) =>
      `export const ${name} = ${code};\nexport type ${name} = typeof ${name}.Type;`,
  },
  typebox: {
    head: 'import { Type, type Static } from "typebox";\n\n',
    unknown: "Type.Unknown()",
    never: "Type.Never()",
    null: "Type.Null()",
    boolean: "Type.Boolean()",
    string: ({ pattern: text, ...limits }) => {
      const { minLength, maxLength } = checked(limits);
      const pattern = text === undefined ? null : patternOf(text);
      return `Type.String(${options([
        ["minLength", minLength],
        ["maxLength", maxLength],
        // As a text, it can also be sent to another program.
        ["pattern", pattern?.isUnicode ? quoteJson(text!) : pattern?.code],
      ])})`;
    },
    number: (limits, isWhole) => {
      const { minimum, maximum, above, below, multipleOf } = checked(limits);
      return `Type.${isWhole ? "Integer" : "Number"}(${options([
        ["minimum", minimum],
        ["maximum", maximum],
        ["exclusiveMinimum", above],
        ["exclusiveMaximum", below],
        ["multipleOf", multipleOf],
      ])})`;
    },
    choices: (values) => {
      const all = values.map((each) => `Type.Literal(${literal(each)})`);
      return all.length === 1 ? all[0]! : `Type.Union([${all.join(", ")}])`;
    },
    array: (items, limits) => {
      const { minItems, maxItems } = checked(limits);
      const more = options([
        ["minItems", minItems],
        ["maxItems", maxItems],
      ]);
      return `Type.Array(${items}${more && `, ${more}`})`;
    },
    record: (values) => `Type.Record(Type.String(), ${values})`,
    object: (fields, isOpen, indent) =>
      isOpen
        ? block(
            "Type.Intersect([Type.Object(",
            fields,
            indent,
            "), Type.Record(Type.String(), Type.Unknown())])",
          )
        : block("Type.Object(", fields, indent, ")"),
    field: (key, code, isRequired) =>
      `${key}: ${isRequired ? code : `Type.Optional(${code})`},`,
    union: (all) => `Type.Union([${all.join(", ")}])`,
    nullable: (code) => `Type.Union([${code}, Type.Null()])`,
    declare: (name, code) =>
      `export const ${name} = ${code};\nexport type ${name} = Static<typeof ${name}>;`,
  },
};

// Comments

const TAGS = [
  ["minimum", "minimum"],
  ["maximum", "maximum"],
  ["above", "exclusiveMinimum"],
  ["below", "exclusiveMaximum"],
  ["multipleOf", "multipleOf"],
  ["minLength", "minLength"],
  ["maxLength", "maxLength"],
  ["pattern", "pattern"],
  ["minItems", "minItems"],
  ["maxItems", "maxItems"],
] as const;

/** Text that cannot end the comment, or tell a compiler what to do. */
const inComment = (text: string) =>
  revealHidden(text)
    .replaceAll(/\p{Surrogate}/gu, "\ufffd")
    .replaceAll("*/", "*\\/")
    .replaceAll(/@(?=ts-|jsx)/gi, "@\\");

function comment(lines: string[], indent: string): string {
  const all = lines
    .flatMap((line) => inComment(line).split(/\r\n?|\n/))
    .map((line) => line.trimEnd());
  if (all.length === 0) return "";
  return all.length === 1
    ? `${indent}/** ${all[0]} */\n`
    : `${indent}/**\n${all.map((line) => `${indent} *${line && ` ${line}`}\n`).join("")}${indent} */\n`;
}

/** Why there is no more than "unknown", also when it is in a list. */
function cutWords({ cut, name, items }: ApiSchema): string[] {
  if (cut === "loop")
    return [`${name ?? "This"} again, which contains itself.`];
  if (cut === "size") return ["Too large to write all of it."];
  return items ? cutWords(items) : [];
}

function about(schema: ApiSchema, kind: TypeKind): string[] {
  const { description, format, limits = {}, deprecated } = schema;
  const tags = TAGS.flatMap(([limit, tag]) => {
    const value = limits[limit];
    const isHeld =
      kind !== "typescript" &&
      !(limit === "pattern" && patternOf(String(value)) === null);
    return value === undefined || isHeld ? [] : [`@${tag} ${value}`];
  });
  return [
    ...(description ? [description] : []),
    ...cutWords(schema),
    ...(format ? [`@format ${format}`] : []),
    ...tags,
    ...(deprecated ? ["@deprecated"] : []),
  ];
}

// The code

const isPlain = (value: JsonValue): value is Plain =>
  typeof value === "string" ||
  typeof value === "boolean" ||
  (typeof value === "number" && Number.isFinite(value));

const keyOf = (name: string) =>
  /^[A-Za-z_$][\w$]*$/.test(name) ? name : quoteJson(name);

function codeOf(schema: ApiSchema, kind: TypeKind, indent = ""): string {
  const writer = WRITERS[kind];
  const code = notNull(schema, kind, indent);
  if (!schema.nullable || code === writer.unknown) return code;
  return code === writer.never ? writer.null : writer.nullable(code);
}

function notNull(schema: ApiSchema, kind: TypeKind, indent: string): string {
  const writer = WRITERS[kind];
  const { type, cut, choices, limits = {}, items, alternatives = [] } = schema;
  if (cut) return writer.unknown;
  if (choices) {
    if (!choices.every(isPlain)) return writer.unknown;
    return choices.length > 0
      ? writer.choices([...new Set(choices)])
      : writer.never;
  }
  switch (type) {
    case "string":
      return writer.string(limits);
    case "integer":
    case "number":
      return writer.number(limits, type === "integer");
    case "boolean":
      return writer.boolean;
    case "array":
      return writer.array(
        items ? codeOf(items, kind, indent) : writer.unknown,
        limits,
      );
    case "object":
      return objectOf(schema, kind, indent);
    case "either": {
      const all = alternatives.map((each) => codeOf(each, kind, indent));
      const codes = [...new Set(all)];
      return codes.length > 1
        ? writer.union(codes)
        : (codes[0] ?? writer.unknown);
    }
    default:
      return writer.unknown;
  }
}

function objectOf(schema: ApiSchema, kind: TypeKind, indent: string): string {
  const writer = WRITERS[kind];
  const { fields = [], others } = schema;
  const inner = `${indent}  `;
  // Zod does not look at this name, so no kind has it.
  const known = fields.filter(({ name }) => name !== "__proto__");
  if (known.length === 0) {
    return writer.record(
      others ? codeOf(others, kind, indent) : writer.unknown,
    );
  }
  const lines = known.map(({ name, required, schema: field }) => {
    const code = codeOf(field, kind, inner);
    return `${comment(about(field, kind), inner)}${inner}${writer.field(keyOf(name), code, required)}\n`;
  });
  if (known.length < fields.length) {
    lines.unshift(`${inner}// A field called __proto__ is left out.\n`);
  }
  if (others && others.type !== "any") {
    // TypeScript cannot say that the other names hold something else.
    lines.push(comment([`Other names hold: ${typeWords(others)}`], inner));
  }
  return writer.object(lines.join(""), others !== undefined, indent);
}

// Names

/** Names that the code itself needs, or that mean something everywhere. */
const TAKEN =
  /^(Array|Boolean|Date|Error|Function|Infinity|Map|NaN|Number|Object|Promise|Record|RegExp|Schema|Set|Static|String|Symbol|Type)$/;

/** `order_item` as `OrderItem`: a name that can stand in code, whatever it is. */
export function typeName(text: string): string {
  const seen = [...text].filter((char) => revealHidden(char) === char).join("");
  const words = seen.match(/(?:(?!_)\p{ID_Continue})+/gu) ?? [];
  const name = words
    .map((word) => {
      const [first = "", ...rest] = word;
      return first.toUpperCase() + rest.join("");
    })
    .join("");
  const valid = /^\p{ID_Start}/u.test(name) ? name : `Type${name}`;
  return TAKEN.test(valid) ? `${valid}Data` : valid;
}

/** The code of one or more types, ready to paste as a file. */
export function typesText(
  types: readonly NamedSchema[],
  kind: TypeKind,
): string {
  const writer = WRITERS[kind];
  const used = new Set<string>();
  const all = types.map(({ name, schema }) => {
    const wanted = typeName(name);
    let own = wanted;
    for (let count = 2; used.has(own); count++) own = `${wanted}${count}`;
    used.add(own);
    return `${comment(about(schema, kind), "")}${writer.declare(own, codeOf(schema, kind))}\n`;
  });
  return `${writer.head}${all.join("\n")}`;
}

/** One schema under a name, or the ones that have names already. */
export const namedTypes = (
  schema: ApiSchema | readonly NamedSchema[] | null,
  name?: string,
): readonly NamedSchema[] =>
  schema === null
    ? []
    : "type" in schema
      ? [{ name: name ?? schema.name ?? "Value", schema }]
      : schema;

// An endpoint

/** Whether the document says anything about the value. */
const says = ({ type, choices }: ApiSchema) =>
  type !== "any" || choices !== undefined;

/** `Create an order` as `Create order`. */
const wordsOf = ({ title, method, path }: ApiOperation) =>
  (title === path ? `${method.toLowerCase()} ${path}` : title)
    .split(/\s+/)
    .filter((word) => !/^(a|an|the)$/i.test(word))
    .slice(0, 6)
    .join(" ");

/** What an endpoint takes: its body, and its other values as one object. */
export function inputTypes(operation: ApiOperation): NamedSchema[] {
  const { body, parameters } = operation;
  const words = wordsOf(operation);
  const places = (["path", "query", "header"] as const).flatMap(
    (place): ApiField[] => {
      const fields = parameters.filter((each) => each.in === place);
      return fields.length === 0
        ? []
        : [
            {
              name: place,
              required: fields.some(({ required }) => required),
              schema: { type: "object", fields },
            },
          ];
    },
  );
  return [
    ...(body &&
    (body.format === "json" || body.format === "form") &&
    says(body.schema)
      ? [{ name: body.schema.name ?? `${words} Body`, schema: body.schema }]
      : []),
    ...(places.length > 0
      ? [
          {
            name: `${words} Params`,
            schema: { type: "object" as const, fields: places },
          },
        ]
      : []),
  ];
}

/** What an endpoint answers when all is well. */
export function outputTypes(operation: ApiOperation): NamedSchema[] {
  const good = operation.answers.filter(({ status }) => status.startsWith("2"));
  // Beside a good answer, the default is about what goes wrong.
  const schema = (
    good.length > 0
      ? good
      : operation.answers.filter(({ status }) => status === "default")
  ).find((each) => each.schema !== null && says(each.schema))?.schema;
  return schema
    ? [{ name: schema.name ?? `${wordsOf(operation)} Response`, schema }]
    : [];
}
