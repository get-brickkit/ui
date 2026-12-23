import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { Marked } from "marked";
import { REGISTRY_ORIGIN } from "../../registry/origin";
import type {
  Block,
  CodeSample,
  DocLink,
  DocNav,
  DocPage,
  GalleryItem,
  Heading,
  SearchEntry,
} from "../../src/lib/docs-types";
import {
  CATALOG,
  DITHER_TOKENS,
  FRAMEWORKS,
  NEEDS_DITHER_TOKENS,
  REGISTRIES,
  type CatalogItem,
  type Framework,
} from "../catalog";
import {
  buildItem,
  NAMESPACE,
  publishedIn,
  registryUrl,
  ROOT,
  withNeeds,
} from "../registry";
import { highlight, languageOf } from "./highlight";
import {
  COMPONENTS_PATH,
  itemsByGroup,
  KITS,
  KITS_PATH,
  PAGES,
  type PageSource,
} from "./pages";
import { propTypes, readProps, readSchema, schemaNames } from "./props";
import { exampleOf, samplesOf, SUFFIX } from "./samples";

const CONTENT = join(ROOT, "content");
const marked = new Marked();
const inline = (text: string) => marked.parseInline(text) as string;
const plain = (text: string) => text.replaceAll(/[`*]/g, "");
const slug = (text: string) =>
  plain(text)
    .toLowerCase()
    .replaceAll(/[^\da-z]+/g, "-")
    .replaceAll(/^-|-$/g, "");
const url = (path: string) => `${REGISTRY_ORIGIN}${path}`;

const sample = (
  title: string,
  text: string,
  language = languageOf(title),
): CodeSample => ({ title, html: highlight(text, language), text });

const fence = (code: string, language: string, title = "") =>
  `\`\`\`${language}${title ? ` ${title}` : ""}\n${code.trimEnd()}\n\`\`\``;

const markdownTable = (head: string[], rows: string[][]) =>
  [head, head.map(() => "---"), ...rows]
    .map((row) => `| ${row.join(" | ")} |`)
    .join("\n");

const NAME: Record<Framework, string> = { react: "React", effect: "Effect" };
/** Where the Markdown of a page is. */
const markdownPath = (path: string, framework: Framework) =>
  `${path}${framework === "react" ? "" : `.${framework}`}.md`;

/** Leaves out the lines between `::only <framework>` and `::end` that are for another one. */
export function textFor(text: string, framework: Framework): string {
  let only: string | null = null;
  const lines = text.split("\n").filter((line) => {
    const [, name] = /^::only (\w+)$/.exec(line) ?? [];
    if (name) {
      if (!FRAMEWORKS.includes(name as Framework)) {
        throw new Error(`${line} names no framework.`);
      }
      only = name;
      return false;
    }
    if (line === "::end") {
      if (only === null) throw new Error("An ::end has nothing to end.");
      only = null;
      return false;
    }
    return only === null || only === framework;
  });
  if (only !== null) throw new Error(`::only ${only} has no ::end.`);
  return lines.join("\n");
}

/** What the page shows, and the same thing as Markdown, side by side. */
type Part = { block: Block; markdown: string };

/** The page of an item, around the text of content/components/<name>.md. */
function itemPage(
  item: CatalogItem,
  text: string,
  framework: Framework,
): string {
  const at = text.search(/^### /m);
  const usage = at < 0 ? text : text.slice(0, at);
  const rest = at < 0 ? "" : text.slice(at);
  if (!item[framework]) {
    throw new Error(`${item.name} has no version for ${NAME[framework]}.`);
  }
  const types = item[framework].flatMap((name) => {
    const file = `${framework}/${name}`;
    return framework === "react"
      ? propTypes(file).map(
          (type) =>
            `### ${type.replace(/Props$/, "").replace(/^Use(\w+)Options$/, "use$1")}\n\n::props ${file} ${type}`,
        )
      : schemaNames(file).map(
          (type) =>
            `### ${type.replace(/(Props|Events)$/, (kind) => ` ${kind.toLowerCase()}`)}\n\n::schema ${file} ${type}`,
        );
  });
  return [
    `::preview ${item.name}`,
    `## Installation\n\n::install ${item.name}`,
    `## Usage\n\n${usage}`,
    `## States\n\n::states ${item.name}`,
    `## API reference\n\n${types.join("\n\n")}`,
    rest,
  ].join("\n\n");
}

const cardOf = (item: CatalogItem): GalleryItem => ({
  name: item.name,
  path: `${COMPONENTS_PATH}/${item.name}`,
  title: item.title,
  description: item.description,
});

/** The components on the screen of a kit, in the order of the catalog. */
const partsOf = (kit: CatalogItem): GalleryItem[] => {
  const needs = withNeeds(kit, "react");
  return itemsByGroup
    .filter(({ key }) => key !== "basics")
    .flatMap(({ items }) => items)
    .filter((item) => needs.includes(item))
    .map(cardOf);
};
const itemNamed = (name: string) => {
  const item = CATALOG.find((each) => each.name === name);
  if (!item) throw new Error(`There is no item ${name}.`);
  return item;
};
const listOf = (items: GalleryItem[]) =>
  items
    .map(
      ({ title, path, description }) => `- [${title}](${path}): ${description}`,
    )
    .join("\n");

const usedSnippets = new Set<string>();

/** Directives: a line that starts with `::` and stands for something generated. */
async function expand(line: string, framework: Framework): Promise<Part[]> {
  const [name = "", ...args] = line.slice(2).trim().split(/\s+/);
  const [first = "", second = ""] = args;
  switch (name) {
    case "shadcn":
      return [
        {
          block: { type: "command", tool: "shadcn", args: args.join(" ") },
          markdown: fence(`npx shadcn@latest ${args.join(" ")}`, "bash"),
        },
      ];
    case "code": {
      const text = readFileSync(join(CONTENT, "snippets", first), "utf8");
      usedSnippets.add(first);
      const title = second || basename(first);
      return [
        {
          block: { type: "code", sample: sample(title, text) },
          markdown: fence(text, languageOf(title), title),
        },
      ];
    }
    case "preview": {
      const { states } = await exampleOf(first);
      const [code] = (await samplesOf(first, framework)).values();
      return [
        {
          block: { type: "preview", item: first },
          markdown: `${states[0]!.title}:\n\n${fence(code!, SUFFIX[framework])}`,
        },
      ];
    }
    case "install":
      return [
        {
          block: { type: "install", item: first },
          markdown: [
            "The registry has to be in your `components.json`. Add it once:",
            fence(
              `npx shadcn@latest registry add ${NAMESPACE[framework]}=${registryUrl(framework)}`,
              "bash",
            ),
            "Then add the item:",
            fence(
              `npx shadcn@latest add ${NAMESPACE[framework]}/${first}`,
              "bash",
            ),
          ].join("\n\n"),
        },
      ];
    case "states": {
      const { states } = await exampleOf(first);
      return [
        {
          block: {
            type: "states",
            rows: states.map((state) => ({
              title: state.title,
              meaning: inline(state.meaning),
              cause: inline(state.cause),
            })),
          },
          markdown: markdownTable(
            ["State", "What it means", "What leads to it"],
            states.map((state) => [state.title, state.meaning, state.cause]),
          ),
        },
      ];
    }
    case "props":
    case "schema": {
      const { doc, props } =
        name === "props" ? readProps(first, second) : readSchema(first, second);
      const head: [string, string, string] = second.endsWith("Events")
        ? ["Event", "Carries", "When"]
        : ["Prop", "Type", "Description"];
      const table: Part = {
        block: {
          type: "props",
          head,
          rows: props.map(({ doc: text, type, ...prop }) => ({
            ...prop,
            type: highlight(`type _ = ${type}`, "ts").replace(
              /^<span class="line">.*?=<\/span>\s*/,
              '<span class="line">',
            ),
            html: inline(text),
          })),
        },
        markdown: markdownTable(
          head,
          props.map((prop) => [
            `\`${prop.name}\``,
            `\`${prop.type.replaceAll("|", "\\|")}\``,
            `${prop.doc}${prop.required ? " Required." : prop.initial ? ` Default: \`${prop.initial}\`.` : ""}`,
          ]),
        ),
      };
      return doc
        ? [
            {
              block: { type: "html", html: marked.parse(doc) as string },
              markdown: doc,
            },
            table,
          ]
        : [table];
    }
    case "kits":
      return [
        {
          // The page draws them as pictures.
          block: { type: "html", html: "" },
          markdown: listOf(
            KITS.map(({ name: kit, kit: path, title, description }) => ({
              name: kit,
              path: `${KITS_PATH}/${path}`,
              title,
              description,
            })),
          ),
        },
      ];
    case "parts":
      return [
        {
          // The page has them above the screen.
          block: { type: "html", html: "" },
          markdown: `The components on it:\n\n${listOf(partsOf(itemNamed(first)))}`,
        },
      ];
    case "screen": {
      const { files } = buildItem(itemNamed(first), framework);
      const { target, content } = files[0]!;
      const title = target.replace("@components/", "components/");
      return [
        {
          block: { type: "code", sample: sample(title, content), fold: "peek" },
          markdown: fence(content, languageOf(title), title),
        },
      ];
    }
    case "group": {
      const { items } = itemsByGroup.find((group) => group.key === first)!;
      return [
        {
          block: {
            type: "gallery",
            items: items.map(cardOf),
          },
          markdown: listOf(items.map(cardOf)),
        },
      ];
    }
    default:
      throw new Error(`Unknown directive: ${line}`);
  }
}

type Parsed = {
  title: string;
  description: string;
  headings: Heading[];
  parts: Part[];
};

async function parse(
  source: PageSource,
  framework: Framework,
): Promise<Parsed> {
  const file = join(CONTENT, source.file);
  if (!existsSync(file)) {
    throw new Error(`${source.path} needs its text in content/${source.file}.`);
  }
  let text = textFor(readFileSync(file, "utf8"), framework);
  let title: string;
  let description: string;
  if (source.item) {
    ({ title, description } = source.item);
    if (source.item.group) text = itemPage(source.item, text, framework);
  } else {
    const head = /^---\ntitle: (.+)\ndescription: (.+)\n---\n/.exec(text);
    if (!head) throw new Error(`${source.file} has no title and description.`);
    [, title, description] = head as unknown as [string, string, string];
    text = text
      .slice(head[0].length)
      .replace(/^::gallery$/m, () =>
        itemsByGroup
          .map(({ key, title: group }) => `## ${group}\n\n::group ${key}`)
          .join("\n\n"),
      );
  }

  const headings: Heading[] = [];
  const parts: Part[] = [];
  let prose: string[] = [];
  const flush = () => {
    const markdown = prose.join("\n").trim();
    prose = [];
    for (const token of marked.lexer(markdown)) {
      if (token.type === "space") continue;
      if (token.type === "code") {
        const [language = "", ...name] = (token.lang ?? "").split(" ");
        parts.push({
          block: {
            type: "code",
            sample: sample(name.join(" "), token.text as string, language),
          },
          markdown: token.raw.trimEnd(),
        });
        continue;
      }
      let html = marked
        .parser([token])
        // A wide table scrolls by itself.
        .replaceAll("<table>", '<div class="table-scroll" tabindex="0"><table>')
        .replaceAll("</table>", "</table></div>");
      if (token.type === "heading") {
        const words = token.text as string;
        const id = slug(words);
        const level = token.depth as 2 | 3;
        if (headings.some((heading) => heading.id === id)) {
          throw new Error(`${source.file} has two headings named #${id}.`);
        }
        headings.push({ id, text: plain(words), level });
        html = `<h${level} id="${id}"><a href="#${id}">${inline(words)}</a></h${level}>`;
      }
      parts.push({
        block: { type: "html", html },
        markdown: token.raw.trimEnd(),
      });
    }
  };

  let fenced = false;
  for (const line of text.split("\n")) {
    if (line.startsWith("```")) fenced = !fenced;
    if (fenced || !line.startsWith("::")) {
      prose.push(line);
      continue;
    }
    flush();
    parts.push(...(await expand(line, framework)));
  }
  flush();
  return { title, description, headings, parts: mergeProse(parts) };
}

/** Paragraphs in a row become one block, so the page has fewer elements. */
function mergeProse(parts: Part[]): Part[] {
  const merged: Part[] = [];
  for (const part of parts) {
    const last = merged.at(-1);
    if (last?.block.type === "html" && part.block.type === "html") {
      last.block.html += part.block.html;
      last.markdown += `\n\n${part.markdown}`;
    } else {
      merged.push({ ...part, block: { ...part.block } });
    }
  }
  return merged;
}

/** Fails for a link to a docs page or a heading that is not there. */
function checkLinks(pages: ReadonlyMap<string, Parsed>) {
  for (const [path, page] of pages) {
    const text = page.parts.map((part) => part.markdown).join("\n");
    for (const [, to, hash] of text.matchAll(
      /\]\((\/(?:docs|kits)[^)#\s]*)?(?:#([^)\s]+))?\)/g,
    )) {
      const target = pages.get(to ?? path);
      if (!target) throw new Error(`${path} links to ${to}, which is no page.`);
      if (hash && !target.headings.some((heading) => heading.id === hash)) {
        throw new Error(`${path} links to #${hash}, which is no heading.`);
      }
    }
  }
}

const toMarkdown = (
  { title, description, parts }: Parsed,
  framework: Framework,
) =>
  `${[`# ${title}`, description, ...parts.map((part) => part.markdown)].join("\n\n")}\n`
    // Links work wherever the file is read.
    .replaceAll(
      /\]\((\/(?:docs\/|kits)[^)#\s]*)(?:#[^)\s]*)?\)/g,
      (_, path: string) => `](${url(markdownPath(path, framework))})`,
    );

/** What search reads: the prose of a page by heading, without its code. */
function proseOf({ headings, parts }: Parsed) {
  const [body = "", ...sections] = parts
    .map((part) => part.markdown)
    .join("\n\n")
    .replaceAll(/^```[\s\S]*?^```$/gm, "")
    .split(/^#{2,3} .*$/m)
    .map((text) =>
      plain(text)
        .replaceAll(/\]\([^)]*\)/g, "")
        .replaceAll(/[\s|[]+/g, " ")
        .trim(),
    );
  return {
    body,
    headings: headings.map(({ id, text }, index) => ({
      id,
      text,
      body: sections[index] ?? "",
    })),
  };
}

/** The colours that an item needs in the stylesheet, for a manual install. */
function coloursOf(items: readonly CatalogItem[]): CodeSample {
  const read = (file: string) =>
    readFileSync(join(CONTENT, "snippets", file), "utf8");
  const status = read("status-colours.css");
  if (!items.some(({ name }) => NEEDS_DITHER_TOKENS.includes(name))) {
    return sample("index.css", status);
  }
  const textures = read("effect/textures.css");
  const { ":root": light, ".dark": dark } = DITHER_TOKENS.css["@layer base"];
  for (const [name, value] of [
    ...Object.entries(light),
    ...Object.entries(dark),
  ]) {
    if (!textures.includes(`${name}: ${value};`)) {
      throw new Error(`textures.css does not say ${name}: ${value}.`);
    }
  }
  return sample("index.css", `${status}\n${textures}`);
}

/** The pages for one framework, with what search and the Manual tab load. */
async function writePages(
  framework: Framework,
  versions: ReadonlyMap<Framework, ReadonlyMap<string, Parsed>>,
  generated: Map<string, string>,
  served: Map<string, string>,
) {
  const parsed = versions.get(framework)!;
  const search: SearchEntry[] = [];
  for (const source of PAGES) {
    const page = parsed.get(source.path)!;
    const beside = PAGES.filter(({ part }) => part === source.part);
    const index = beside.indexOf(source);
    const linkTo = (other: PageSource | undefined) =>
      other ? { path: other.path, title: parsed.get(other.path)!.title } : null;
    const samples: DocPage["samples"] = {};
    let manual: DocPage["manual"] = null;
    let dithered = false;
    if (source.item) {
      const title = `example.${SUFFIX[framework]}`;
      for (const [id, code] of await samplesOf(source.item.name, framework)) {
        samples[id] = sample(title, code);
      }
      const items = withNeeds(source.item, framework);
      const built = items.map((item) => buildItem(item, framework));
      // All items have the constant, and some use it.
      dithered = built.some(({ files }) =>
        files.some(
          ({ target, content }) =>
            !target.endsWith("/core/styles.ts") &&
            /\bSOLID|dither=off/.test(content),
        ),
      );
      manual = {
        npm: [...new Set(built.flatMap((item) => item.dependencies))],
        registries: Object.values(REGISTRIES).filter((address) =>
          built.some((item) => item.registryDependencies.includes(address)),
        ),
        colours: coloursOf(items),
        // The item itself first, and then what it needs.
        files: [built.at(-1)!, ...built.slice(0, -1)].flatMap((item) =>
          item.files.map((file) => file.target.replace("@components/", "")),
        ),
      };
    }
    generated.set(
      `pages/${framework}${source.path}.json`,
      JSON.stringify({
        framework,
        versions:
          new Set(
            [...versions.values()].map((pages) =>
              JSON.stringify(pages.get(source.path)),
            ),
          ).size > 1,
        namespace: NAMESPACE[framework],
        path: source.path,
        markdown: markdownPath(source.path, framework),
        title: page.title,
        description: page.description,
        headings: page.headings,
        blocks: page.parts.map((part) => part.block),
        previous: linkTo(beside[index - 1]),
        next: linkTo(beside[index + 1]),
        samples,
        manual,
        item: source.item?.name ?? null,
        dithered,
        parts: source.item?.kit ? partsOf(source.item) : null,
      } satisfies DocPage),
    );
    served.set(
      markdownPath(source.path, framework).slice(1),
      toMarkdown(page, framework),
    );
    search.push({
      path: source.path,
      title: page.title,
      description: page.description,
      group: source.group,
      ...proseOf(page),
    });
  }
  served.set(`search-${framework}.json`, JSON.stringify(search));

  // The Manual tab loads this when it is opened.
  const files: Record<string, CodeSample> = {};
  for (const item of publishedIn(framework)) {
    for (const file of buildItem(item, framework).files) {
      const path = file.target.replace("@components/", "");
      files[path] = sample(`components/${path}`, file.content);
    }
  }
  served.set(`source-${framework}.json`, JSON.stringify(files));
  if (framework === "react") {
    const card = Object.values(files).filter(({ title }) =>
      /\/metric(-card)?\.tsx?$/.test(title),
    );
    generated.set("metric-card.json", JSON.stringify(card));
  }
}

/** Everything the site needs, as files: for src/generated and for public. */
export async function buildDocs(): Promise<{
  generated: Map<string, string>;
  served: Map<string, string>;
}> {
  const generated = new Map<string, string>();
  const served = new Map<string, string>();
  const versions = new Map<Framework, ReadonlyMap<string, Parsed>>();
  for (const framework of FRAMEWORKS) {
    const parsed = new Map<string, Parsed>();
    for (const source of PAGES) {
      parsed.set(source.path, await parse(source, framework));
    }
    checkLinks(parsed);
    versions.set(framework, parsed);
  }
  for (const framework of FRAMEWORKS) {
    await writePages(framework, versions, generated, served);
  }
  const parsed = versions.get("react")!;
  const unused = readdirSync(join(CONTENT, "snippets"), { recursive: true })
    // Windows writes the folders with a backslash.
    .map((file) => String(file).replaceAll("\\", "/"))
    .filter((file) => file.includes(".") && !usedSnippets.has(file));
  if (unused.length > 0) throw new Error(`No page shows ${unused.join(", ")}.`);

  const nav: DocNav = [];
  const kits: DocLink[] = [];
  for (const { path, group: title, part } of PAGES) {
    const link = { path, title: parsed.get(path)!.title };
    if (part === "kits") {
      kits.push(link);
      continue;
    }
    const group = nav.find((each) => each.title === title);
    if (group) group.pages.push(link);
    else nav.push({ title, pages: [link] });
  }
  generated.set("nav.json", JSON.stringify(nav));
  generated.set("kits.json", JSON.stringify(kits));

  served.set(
    "sitemap.xml",
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${["/", ...PAGES.map((page) => page.path)].map((path) => `  <url><loc>${url(path)}</loc></url>`).join("\n")}
</urlset>
`,
  );
  served.set(
    "robots.txt",
    `User-agent: *\nAllow: /\n\nSitemap: ${url("/sitemap.xml")}\n`,
  );
  served.set(
    "llms.txt",
    `# Brick UI

> Components for observability, devops and internal tools, as a shadcn registry. Every component has a version for React 19 and one for Effect UI, the preview in \`effect\` 4. They look and behave the same.

${FRAMEWORKS.flatMap((framework) =>
  [...nav, { title: "Kits", pages: kits }].map(
    (group) =>
      `## ${NAME[framework]}: ${group.title}\n\n${group.pages
        .map(
          ({ path, title }) =>
            `- [${title}](${url(markdownPath(path, framework))}): ${versions.get(framework)!.get(path)!.description}`,
        )
        .join("\n")}`,
  ),
).join("\n\n")}

## Registry

${FRAMEWORKS.map(
  (framework) =>
    `- [Items for ${NAME[framework]}](${registryUrl(framework).replace("{name}", "registry")}): the list that the shadcn CLI and its MCP server read as \`${NAMESPACE[framework]}\`. An item is at \`${registryUrl(framework)}\`.`,
).join("\n")}
`,
  );
  return { generated, served };
}
