import { existsSync } from "node:fs";
import { join } from "node:path";
import { format } from "oxfmt";
import type { Example } from "../../examples/define";
import type { CatalogItem } from "../catalog";
import { ROOT } from "../registry";

const fileOf = (item: string) => join(ROOT, "examples", `${item}.tsx`);

/** True for a component, and false for a part that others are made of. */
export const hasExample = ({ name }: CatalogItem) => existsSync(fileOf(name));

export async function exampleOf(item: string): Promise<Example<unknown>> {
  const file = fileOf(item);
  if (!existsSync(file)) {
    throw new Error(`${item} has a page, so it needs examples/${item}.tsx.`);
  }
  return ((await import(file)) as { default: Example<unknown> }).default;
}

/** A value as TypeScript. Text of many lines is written as one line repeated. */
function literal(value: unknown): string {
  const text = JSON.stringify(value, (_, each: unknown) => {
    if (typeof each !== "string" || each.length < 500) return each;
    const lines = each.split("\n");
    return `REPEAT ${lines.length} ${lines[0]}\n`;
  });
  return text.replaceAll(
    /"REPEAT (\d+) ((?:[^"\\]|\\.)*)"/g,
    (_, count: string, line: string) => `"${line}".repeat(${count})`,
  );
}

/** The code for every state of an item, ready to paste into a project. */
export async function samplesOf(item: string): Promise<Map<string, string>> {
  const { states, code } = await exampleOf(item);
  const samples = new Map<string, string>();
  for (const state of states) {
    const imports = new Map<string, Set<string>>();
    const constants: string[] = [];
    const attributes: string[] = [];
    for (const [name, value] of Object.entries(state.props as object)) {
      if (value === undefined) continue;
      const known = value === null ? undefined : code.data[name];
      if (known) {
        // `ToolCall as Call` for a type that has the name of the component.
        const [type, from] = known;
        const imported = type.replace("[]", "");
        imports.set(from, (imports.get(from) ?? new Set()).add(imported));
        constants.push(
          `const ${name}: ${type.split(" as ").at(-1)} = ${literal(value)};`,
        );
        attributes.push(`${name}={${name}}`);
      } else {
        attributes.push(
          value === true
            ? name
            : typeof value === "string" && !/["\\\n]/.test(value)
              ? `${name}="${value}"`
              : `${name}={${literal(value)}}`,
        );
      }
    }
    const types = [...imports].map(
      ([from, names]) =>
        `import type { ${[...names].join(", ")} } from "@/components/brick/${from}";`,
    );
    const source = `${[code.imports, ...types].join("\n")}

${constants.join("\n")}

export function Example() { ${code.body(attributes.join(" "))} }`;
    const done = await format("example.tsx", source, { printWidth: 76 });
    if (done.errors.length > 0) {
      throw new Error(`${item} ${state.id}: ${JSON.stringify(done.errors)}`);
    }
    samples.set(state.id, done.code);
  }
  return samples;
}
