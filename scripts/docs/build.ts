import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { Marked } from "marked";
import { REGISTRY_ORIGIN } from "../../registry/origin";
import type {
  Block,
  CodeSample,
  DocNav,
  DocPage,
  GalleryItem,
  Heading,
  SearchEntry,
} from "../../src/lib/docs-types";
import { CATALOG, type CatalogItem } from "../catalog";
import { buildItem, ROOT, withNeeds } from "../registry";
import { highlight, languageOf } from "./highlight";
import { COMPONENTS_PATH, itemsByGroup, PAGES, type PageSource } from "./pages";
import { propTypes, readProps } from "./props";
import { exampleOf, samplesOf } from "./samples";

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

/** What the page shows, and the same thing as Markdown, side by side. */
type Part = { block: Block; markdown: string };

/** The page of an item, around the text of content/components/<name>.md. */
function itemPage(item: CatalogItem, text: string): string {
  const at = text.search(/^### /m);
  const usage = at < 0 ? text : text.slice(0, at);
  const rest = at < 0 ? "" : text.slice(at);
  const files = item.files.filter((file) => !file.startsWith("core/"));
  const types = files.flatMap((file) =>
    propTypes(`react/${file}`).map(
      (type) =>
        `### ${type.replace(/Props$/, "").replace(/^Use(\w+)Options$/, "use$1")}\n\n::props react/${file} ${type}`,
    ),
  );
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

const usedSnippets = new Set<string>();

/** Directives: a line that starts with `::` and stands for something generated. */
async function expand(line: string): Promise<Part[]> {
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
      const [code] = (await samplesOf(first)).values();
      return [
        {
          block: { type: "preview", item: first },
          markdown: `${states[0]!.title}:\n\n${fence(code!, "tsx")}`,
        },
      ];
    }
    case "demo":
      return [
        {
          block: { type: "demo" },
          markdown: `The page has an agent run whose connection you can break: ${url("/docs/resilience")}`,
        },
      ];
    case "install":
      return [
        {
          block: { type: "install", item: first },
          markdown: fence(`npx shadcn@latest add @brick/${first}`, "bash"),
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
    case "props": {
      const { doc, props } = readProps(first, second);
      const table: Part = {
        block: {
          type: "props",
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
          ["Prop", "Type", "Description"],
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
    case "group": {
      const { items } = itemsByGroup.find((group) => group.key === first)!;
      return [
        {
          block: {
            type: "gallery",
            items: items.map(cardOf),
          },
          markdown: items
            .map(
              (item) =>
                `- [${item.title}](${COMPONENTS_PATH}/${item.name}): ${item.description}`,
            )
            .join("\n"),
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

async function parse(source: PageSource): Promise<Parsed> {
  const file = join(CONTENT, source.file);
  if (!existsSync(file)) {
    throw new Error(`${source.path} needs its text in content/${source.file}.`);
  }
  let text = readFileSync(file, "utf8");
  let title: string;
  let description: string;
  if (source.item) {
    ({ title, description } = source.item);
    text = itemPage(source.item, text);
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
    parts.push(...(await expand(line)));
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
      /\]\((\/docs[^)#\s]*)?(?:#([^)\s]+))?\)/g,
    )) {
      const target = pages.get(to ?? path);
      if (!target) throw new Error(`${path} links to ${to}, which is no page.`);
      if (hash && !target.headings.some((heading) => heading.id === hash)) {
        throw new Error(`${path} links to #${hash}, which is no heading.`);
      }
    }
  }
}

const toMarkdown = ({ title, description, parts }: Parsed) =>
  `${[`# ${title}`, description, ...parts.map((part) => part.markdown)].join("\n\n")}\n`
    // Links work wherever the file is read.
    .replaceAll(
      /\]\((\/docs\/[^)#\s]*)(?:#[^)\s]*)?\)/g,
      (_, path: string) => `](${url(path)}.md)`,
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

/** Everything the site needs, as files: for src/generated and for public. */
export async function buildDocs(): Promise<{
  generated: Map<string, string>;
  served: Map<string, string>;
}> {
  const parsed = new Map<string, Parsed>();
  for (const source of PAGES) parsed.set(source.path, await parse(source));
  checkLinks(parsed);
  const unused = readdirSync(join(CONTENT, "snippets")).filter(
    (file) => !usedSnippets.has(file),
  );
  if (unused.length > 0) throw new Error(`No page shows ${unused.join(", ")}.`);

  const generated = new Map<string, string>();
  const served = new Map<string, string>();
  const links = [...parsed].map(([path, { title }]) => ({ path, title }));
  const nav: DocNav = [];
  const search: SearchEntry[] = [];

  for (const [index, source] of PAGES.entries()) {
    const page = parsed.get(source.path)!;
    const samples: DocPage["samples"] = {};
    const manual: DocPage["manual"] = { npm: [], files: [] };
    if (source.item) {
      for (const [id, code] of await samplesOf(source.item.name)) {
        samples[id] = sample("example.tsx", code);
      }
      const built = withNeeds(source.item).map((item) => buildItem(item));
      manual.npm.push(...new Set(built.flatMap((item) => item.dependencies)));
      manual.files.push(
        ...built.flatMap((item) =>
          item.files.map((file) => file.target.replace("@components/", "")),
        ),
      );
    }
    generated.set(
      `pages${source.path}.json`,
      JSON.stringify({
        path: source.path,
        title: page.title,
        description: page.description,
        headings: page.headings,
        blocks: page.parts.map((part) => part.block),
        previous: links[index - 1] ?? null,
        next: links[index + 1] ?? null,
        samples,
        manual,
      } satisfies DocPage),
    );
    served.set(`${source.path.slice(1)}.md`, toMarkdown(page));
    search.push({
      path: source.path,
      title: page.title,
      description: page.description,
      group: source.group,
      ...proseOf(page),
    });
    const group = nav.find((each) => each.title === source.group);
    if (group) group.pages.push(links[index]!);
    else nav.push({ title: source.group, pages: [links[index]!] });
  }
  generated.set("nav.json", JSON.stringify(nav));
  generated.set(
    "catalog.json",
    JSON.stringify(
      itemsByGroup
        .filter(({ items }) => items.length > 0)
        .map(({ title, items }) => ({ title, items: items.map(cardOf) })),
    ),
  );
  served.set("search.json", JSON.stringify(search));

  // The Manual tab loads this when it is opened.
  const files: Record<string, CodeSample> = {};
  for (const item of CATALOG) {
    for (const file of buildItem(item).files) {
      const path = file.target.replace("@components/", "");
      files[path] = sample(path, file.content);
    }
  }
  served.set("source.json", JSON.stringify(files));

  // What one command adds to a project, for the tree on the home page.
  const card = CATALOG.find((item) => item.name === "approval-card")!;
  const added = withNeeds(card)
    .flatMap((item) => buildItem(item).files)
    .map((file) => file.target.replace("@components/", ""))
    .toSorted();
  for (const path of added) {
    generated.set(`added/${path}.json`, JSON.stringify(files[path]));
  }
  generated.set(
    "added.json",
    JSON.stringify(
      added.map((path) => ({
        path,
        lines: files[path]!.text.trimEnd().split("\n").length,
      })),
    ),
  );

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

> Screens for teams that build internal tools, as a shadcn registry for React. They end in the right state after retries, partial streams, dropped connections and page refreshes.

${nav
  .map(
    (group) =>
      `## ${group.title}\n\n${group.pages
        .map(
          (page) =>
            `- [${page.title}](${url(`${page.path}.md`)}): ${parsed.get(page.path)!.description}`,
        )
        .join("\n")}`,
  )
  .join("\n\n")}

## Registry

- [Items](${url("/r/registry.json")}): the list that the shadcn CLI and its MCP server read. An item is at \`${url("/r/{name}.json")}\`.
`,
  );
  return { generated, served };
}
