import { choiceText, typeWords, type ApiLimits, type ApiSchema } from "./api";
import { plural } from "./format";

export type SchemaRow = {
  key: string;
  depth: number;
  /** Null for one of several alternatives without a name. */
  name: string | null;
  type: string;
  required: boolean;
  deprecated: boolean;
  description: string | null;
  /** Limits, the default and an example, in words. */
  facts: string[];
  /** Null when there is nothing in it. */
  open: boolean | null;
  /** Set for one of several that the value above can be. */
  alternative: "either" | "or" | null;
};

const LIMITS: ReadonlyArray<
  readonly [keyof ApiLimits, (value: never) => string]
> = [
  ["minimum", (value: number) => `${value} or more`],
  ["above", (value: number) => `more than ${value}`],
  ["maximum", (value: number) => `${value} or less`],
  ["below", (value: number) => `less than ${value}`],
  ["multipleOf", (value: number) => `a multiple of ${value}`],
  ["minLength", (value: number) => `at least ${plural(value, "character")}`],
  ["maxLength", (value: number) => `at most ${plural(value, "character")}`],
  ["minItems", (value: number) => `at least ${plural(value, "item")}`],
  ["maxItems", (value: number) => `at most ${plural(value, "item")}`],
  ["pattern", (value: string) => `matches ${value}`],
];

/** What a schema says about a value, apart from its type. */
export function schemaFacts(schema: ApiSchema): string[] {
  const { limits = {}, nullable, initial, choices, cut, example } = schema;
  return [
    nullable ? "can be null" : null,
    ...LIMITS.map(([key, words]) =>
      limits[key] === undefined ? null : words(limits[key] as never),
    ),
    // The type names only the first few.
    choices && choices.length > 4
      ? `one of ${choices.map(choiceText).join(", ")}`
      : null,
    initial === undefined || schema.secret
      ? null
      : `${choiceText(initial)} by default`,
    example === undefined || typeof example === "object" || schema.secret
      ? null
      : `for example ${choiceText(example)}`,
    cut === "loop" ? "contains itself, so it stops here" : null,
    cut === "size" ? "too large to show all of it" : null,
  ].filter((fact) => fact !== null);
}

type Part = Pick<SchemaRow, "name" | "required" | "alternative"> & {
  schema: ApiSchema;
};

/** What is inside: the fields, or the alternatives, of it or of its items. */
function partsOf(schema: ApiSchema): Part[] {
  // A list of lists of orders shows the fields of an order.
  let inner = schema;
  while (inner.type === "array" && inner.items) inner = inner.items;
  const { fields = [], others, alternatives = [] } = inner;
  return [
    ...fields.map((field) => ({ ...field, alternative: null })),
    ...(others && (others.type !== "any" || others.name)
      ? [
          {
            name: "any other name",
            required: false,
            schema: others,
            alternative: null,
          },
        ]
      : []),
    ...alternatives.map((each, index) => ({
      name: each.name ?? null,
      required: false,
      schema: each,
      alternative: index === 0 ? ("either" as const) : ("or" as const),
    })),
  ];
}

/** Levels that are open at first. */
const OPEN_LEVELS = 2;

/**
 * The rows of a schema that are on screen. `turned` has the keys of the rows
 * that somebody opened or closed.
 */
export function schemaRows(
  schema: ApiSchema,
  turned: readonly string[],
): SchemaRow[] {
  const rows: SchemaRow[] = [];
  const visit = (
    { name, required, schema: each, alternative }: Part,
    key: string,
    depth: number,
  ) => {
    const parts = partsOf(each);
    const open =
      parts.length === 0
        ? null
        : depth < OPEN_LEVELS - 1 !== turned.includes(key);
    rows.push({
      key,
      depth,
      name,
      type: typeWords(each),
      required,
      deprecated: each.deprecated === true,
      description: each.description ?? null,
      facts: schemaFacts(each),
      open,
      alternative,
    });
    if (open) {
      for (const [index, part] of parts.entries()) {
        visit(part, `${key}/${index}`, depth + 1);
      }
    }
  };
  const parts = partsOf(schema);
  // An object is shown by its fields. A plain value is a row of its own.
  if (parts.length === 0) {
    visit({ name: null, required: false, schema, alternative: null }, "0", 0);
  }
  for (const [index, part] of parts.entries()) visit(part, String(index), 0);
  return rows;
}
