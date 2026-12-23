import { existsSync } from "node:fs";
import { join } from "node:path";
import { format } from "oxfmt";
import type { Example, ExampleCode } from "../../examples/define";
import type { EffectExample } from "../../examples/effect/define";
import type { CatalogItem, Framework } from "../catalog";
import { ROOT } from "../registry";

const fileOf = (item: string) => join(ROOT, "examples", `${item}.tsx`);

/** True for a component, and false for a part that others are made of. */
export const hasExample = ({ name }: CatalogItem) => existsSync(fileOf(name));

const load = async <T>(item: string, file: string): Promise<T> => {
  if (!existsSync(file)) {
    throw new Error(`${item} needs ${file.slice(ROOT.length + 1)}.`);
  }
  return ((await import(file)) as { default: T }).default;
};
export const exampleOf = (item: string) =>
  load<Example<unknown>>(item, fileOf(item));

/** What a file of code is called, for each framework. */
export const SUFFIX: Record<Framework, string> = { react: "tsx", effect: "ts" };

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

const attribute = (name: string, value: unknown) =>
  value === true
    ? name
    : typeof value === "string" && !/["\\\n]/.test(value)
      ? `${name}="${value}"`
      : `${name}={${literal(value)}}`;

/** Not every state needs every import, and an unused one stops a build. */
function isUsed(line: string, code: string): boolean {
  const names = /^import (?:type )?(?:\{([^}]*)\}|(\w+)) from/.exec(line);
  if (!names) return true;
  return (names[1] ?? names[2]!)
    .split(",")
    .map((name) => name.trim().split(" as ").at(-1)!.replace("type ", ""))
    .some((name) => new RegExp(`\\b${name}\\b`).test(code));
}

function sampleOf(
  code: ExampleCode,
  props: object,
  framework: Framework,
): string {
  const imports = new Map<string, Set<string>>();
  const constants: string[] = [];
  const given: string[] = [];
  const react = framework === "react";
  for (const [name, value] of Object.entries(props)) {
    if (value === undefined) continue;
    const known = value === null ? undefined : code.data[name];
    if (!known) {
      given.push(react ? attribute(name, value) : `${name}: ${literal(value)}`);
      continue;
    }
    if ("make" in known) {
      constants.push(`const ${name} = ${known.make(value as never)};`);
      given.push(react ? `${name}={${name}}` : name);
      continue;
    }
    // `ToolCall as Call` for a type that has the name of the component.
    const [type, from] = known;
    const imported = type.replace("[]", "");
    imports.set(from, (imports.get(from) ?? new Set()).add(imported));
    constants.push(
      `const ${name}: ${type.split(" as ").at(-1)} = ${literal(value)};`,
    );
    given.push(react ? `${name}={${name}}` : name);
  }
  const types = [...imports].map(
    ([from, names]) =>
      `import type { ${[...names].join(", ")} } from "@/components/brick/${from}";`,
  );
  const written = given.join(react ? " " : ", ");
  const first =
    typeof code.imports === "string" ? code.imports : code.imports(written);
  const body = react
    ? `export function Example() { ${code.body(written)} }`
    : code.body(written);
  const rest = `${constants.join("\n")}\n${body}`;
  return `${[...first.split("\n").filter((line) => isUsed(line, rest)), ...types].join("\n")}

${constants.join("\n")}

${body}`;
}

/** The code for every state of an item, ready to paste into a project. */
export async function samplesOf(
  item: string,
  framework: Framework,
): Promise<Map<string, string>> {
  const { states, code } = await exampleOf(item);
  const own =
    framework === "react"
      ? code
      : (
          await load<EffectExample<unknown>>(
            item,
            join(ROOT, "examples/effect", `${item}.ts`),
          )
        ).code;
  const samples = new Map<string, string>();
  for (const state of states) {
    const file = `example.${SUFFIX[framework]}`;
    const source = sampleOf(own, state.props as object, framework);
    const done = await format(file, source, { printWidth: 76 });
    if (done.errors.length > 0) {
      throw new Error(`${item} ${state.id}: ${JSON.stringify(done.errors)}`);
    }
    samples.set(state.id, done.code);
  }
  return samples;
}
