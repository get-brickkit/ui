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

/**
 * Reads the members of `export type <name> = { ... }` with their comments, and
 * the defaults from the component that takes them. The tables in the docs are
 * made of this, so they say what the code says. A prop without a comment fails.
 */
export function readProps(
  file: string,
  name: string,
): { doc: string | null; props: Prop[] } {
  const source = readFileSync(join(ROOT, "registry", file), "utf8");
  const { program, comments } = parseSync(file, source);
  const body = program.body as unknown as Node[];
  const exported = body
    .filter((node) => node.type === "ExportNamedDeclaration")
    .map((node) => node.declaration as Node | null)
    .filter((node) => node !== null);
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
    const initial = defaults.get(key) ?? null;
    return {
      name: key,
      type: source
        .slice(type.start, type.end)
        .replaceAll(/\s+/g, " ")
        .replace(/^\| /, "")
        .replace(/ \| undefined$/, "")
        .replace(/^\((.*)\)$/, "$1"),
      required: !member.optional,
      // A constant's name says nothing to a reader.
      initial: initial && /^[A-Z_]+$/.test(initial) ? null : initial,
      doc: comment,
    };
  });
  return { doc, props };
}

/** The types in a file that a page lists: `ButtonProps`, `UseRunOptions`. */
export function propTypes(file: string): string[] {
  const source = readFileSync(join(ROOT, "registry", file), "utf8");
  return [...source.matchAll(/^export type (\w+(?:Props|Options)) = \{/gm)].map(
    (match) => match[1]!,
  );
}
