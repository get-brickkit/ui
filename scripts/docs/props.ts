import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parseSync } from "vite";
import { ROOT } from "../registry";

export type Prop = {
  name: string;
  type: string;
  required: boolean;
  initial: string | null;
  doc: string;
};

type Node = { type: string; start: number; end: number } & Record<string, any>;

/** What a file exports, and the comment before a place in it. */
function read(file: string) {
  const source = readFileSync(join(ROOT, "registry", file), "utf8");
  const { program, comments } = parseSync(file, source);
  const body = program.body as unknown as Node[];
  const exported = body
    .filter((node) => node.type === "ExportNamedDeclaration")
    .map((node) => node.declaration as Node | null)
    .filter((node) => node !== null);
  /** The text of the doc comment that ends right before `start`. */
  const commentBefore = (start: number) => {
    const comment = comments.findLast(
      (each) =>
        each.end <= start &&
        source.slice(each.end, start).trim() === "" &&
        each.value.startsWith("*"),
    );
    if (!comment) return null;
    return comment.value
      .split("\n")
      .map((line) => line.replace(/^\s*\*? ?/, ""))
      .join(" ")
      .trim();
  };
  return { source, body, exported, commentBefore };
}

/** A default as code. A constant's name says nothing to a reader. */
const shown = (initial: string | undefined) =>
  initial === undefined || /^[A-Z_]+$/.test(initial) ? null : initial;

/**
 * Reads the members of `export type <name> = { ... }` with their comments, and
 * the defaults from the component that takes them. The tables in the docs are
 * made of this, so they say what the code says. A prop without a comment fails.
 */
export function readProps(
  file: string,
  name: string,
): { doc: string | null; props: Prop[] } {
  const { source, exported, commentBefore } = read(file);
  const alias = exported.find(
    (node) => node.type === "TSTypeAliasDeclaration" && node.id.name === name,
  );
  if (!alias) throw new Error(`${file} does not export the type ${name}.`);

  const members: Node[] = [];
  const collect = (node: Node) => {
    if (node.type === "TSTypeLiteral") members.push(...node.members);
    if (node.type === "TSIntersectionType") node.types.forEach(collect);
  };
  collect(alias.typeAnnotation);
  if (members.length === 0) throw new Error(`${name} has no members to read.`);

  let doc: string | null = null;
  const defaults = new Map<string, string>();
  for (const node of exported) {
    if (node.type !== "FunctionDeclaration") continue;
    const [props] = node.params as Node[];
    if (props?.typeAnnotation?.typeAnnotation?.typeName?.name !== name) {
      continue;
    }
    doc = commentBefore(node.start - "export ".length);
    for (const property of (props.properties ?? []) as Node[]) {
      if (property.value?.type === "AssignmentPattern") {
        const { right } = property.value;
        defaults.set(property.key.name, source.slice(right.start, right.end));
      }
    }
  }

  const props = members.map((member) => {
    const key = member.key.name as string;
    const comment = commentBefore(member.start);
    if (!comment) throw new Error(`${name}.${key} in ${file} has no comment.`);
    const { typeAnnotation: type } = member.typeAnnotation as Node;
    return {
      name: key,
      type: source
        .slice(type.start, type.end)
        .replaceAll(/\s+/g, " ")
        .replace(/^\| /, "")
        .replace(/ \| undefined$/, "")
        .replace(/^\((.*)\)$/, "$1"),
      required: !member.optional,
      initial: shown(defaults.get(key)),
      doc: comment,
    };
  });
  return { doc, props };
}

/** A Schema in the words of TypeScript, as far as the items use them. */
function typeOf(node: Node, source: string): string {
  const text = source.slice(node.start, node.end);
  if (node.type === "Identifier") return text;
  if (node.type === "MemberExpression") return node.property.name.toLowerCase();
  const [first] = node.arguments as Node[];
  const inner = () => typeOf(first!, source);
  switch (node.callee.property.name as string) {
    case "optional":
      return inner();
    case "NullOr":
      return `${inner()} | null`;
    case "Array":
      return inner().includes("|") ? `(${inner()})[]` : `${inner()}[]`;
    case "Literals":
      return (first!.elements as Node[])
        .map((each) => source.slice(each.start, each.end))
        .join(" | ");
    case "Union":
      return (first!.elements as Node[])
        .map((each) => typeOf(each, source))
        .join(" | ");
    default:
      throw new Error(`The props table cannot read ${text}.`);
  }
}

/**
 * The same for an Effect component: the fields of `export const <name> =
 * Schema.Struct({ ... })`, or the events of `UiSchema.TaggedEnum({ ... })`. The
 * defaults come from where the views of the file take `h.props` apart.
 */
export function readSchema(
  file: string,
  name: string,
): { doc: string | null; props: Prop[] } {
  const { source, body, exported, commentBefore } = read(file);
  const constants = exported.flatMap((node) =>
    node.type === "VariableDeclaration"
      ? (node.declarations as Node[]).map((each) => ({ node, each }))
      : [],
  );
  const schema = constants.find(({ each }) => each.id.name === name)?.each;
  if (!schema) throw new Error(`${file} does not export ${name}.`);
  const component = constants.find(
    ({ each }) => `${each.id.name}Props` === name,
  );

  const defaults = new Map<string, string>();
  const visit = (value: unknown) => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (typeof value !== "object" || value === null) return;
    const node = value as Node;
    if (
      node.type === "VariableDeclarator" &&
      node.id.type === "ObjectPattern" &&
      node.init?.object?.name === "h" &&
      node.init.property.name === "props"
    ) {
      for (const property of node.id.properties as Node[]) {
        if (property.value?.type !== "AssignmentPattern") continue;
        const { right } = property.value;
        defaults.set(property.key.name, source.slice(right.start, right.end));
      }
    }
    Object.values(node).forEach(visit);
  };
  visit(body);

  const props = (schema.init.arguments[0].properties as Node[]).map((field) => {
    const key = field.key.name as string;
    const doc = commentBefore(field.start);
    if (!doc) throw new Error(`${name}.${key} in ${file} has no comment.`);
    const value = field.value as Node;
    if (value.type === "ObjectExpression") {
      const fields = (value.properties as Node[]).map(
        (each) => `${each.key.name}: ${typeOf(each.value, source)}`,
      );
      const type = fields.length > 0 ? `{ ${fields.join("; ")} }` : "{}";
      return { name: key, type, required: false, initial: null, doc };
    }
    return {
      name: key,
      type: typeOf(value, source),
      required: value.callee?.property.name !== "optional",
      initial: shown(defaults.get(key)),
      doc,
    };
  });
  return {
    doc: component
      ? commentBefore(component.node.start - "export ".length)
      : null,
    props,
  };
}

/** The Schemas in a file that a page lists: `RequestLogProps`, `RequestLogEvents`. */
export function schemaNames(file: string): string[] {
  const source = readFileSync(join(ROOT, "registry", file), "utf8");
  return [...source.matchAll(/^export const (\w+(?:Props|Events)) = /gm)].map(
    (match) => match[1]!,
  );
}

/** The types in a file that a page lists: `ButtonProps`, `UseRunOptions`. */
export function propTypes(file: string): string[] {
  const source = readFileSync(join(ROOT, "registry", file), "utf8");
  return [...source.matchAll(/^export type (\w+(?:Props|Options)) = \{/gm)].map(
    (match) => match[1]!,
  );
}
