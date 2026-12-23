// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CATALOG, FRAMEWORKS } from "../../scripts/catalog";
import { buildDocs } from "../../scripts/docs/build";
import {
  buildItem,
  buildRegistry,
  filesOf,
  publishedIn,
  registryUrl,
  ROOT,
  withNeeds,
} from "../../scripts/registry";

describe.each(FRAMEWORKS)("the catalog for %s", (framework) => {
  const published = publishedIn(framework);
  const pages = CATALOG.filter((item) => item.group);

  it("has every item with a page, and of the others only what those need", () => {
    const names = published.map(({ name }) => name);
    expect(names).toEqual(
      expect.arrayContaining(pages.map(({ name }) => name)),
    );
    for (const hidden of ["agent-run", "approval-card", "mcp-inspector"]) {
      expect(names).not.toContain(hidden);
    }
    const served = [...buildRegistry().keys()];
    const folder = framework === "react" ? "" : "effect/";
    expect(served).not.toContain(`${folder}approval-card.json`);
    const addresses = published.map(({ name }) =>
      registryUrl(framework).replace("{name}", name),
    );
    for (const item of published) {
      for (const need of buildItem(item, framework).registryDependencies) {
        if (need.includes("dithercn")) continue;
        expect(addresses, item.name).toContain(need);
      }
    }
  });

  it("lists what an item needs before the item", () => {
    for (const item of CATALOG.filter((each) => each[framework])) {
      const order = withNeeds(item, framework);
      const at = new Map(order.map(({ name }, index) => [name, index]));
      for (const each of order) {
        for (const need of buildItem(each, framework).registryDependencies) {
          const name = need.replace(/^.*\/|\.json$/g, "");
          if (!at.has(name)) continue;
          expect(at.get(name), `${name} for ${each.name}`).toBeLessThan(
            at.get(each.name)!,
          );
        }
      }
    }
  });

  it("brings the functions that the page of an item names", () => {
    const core = join(ROOT, "registry/core");
    const home = new Map(
      readdirSync(core).flatMap((file) =>
        [
          ...readFileSync(join(core, file), "utf8").matchAll(
            /^export (?:const|function) ([a-z]\w+)/gm,
          ),
        ].map((match) => [match[1]!, `core/${file}`] as const),
      ),
    );
    for (const item of pages) {
      const file = join(ROOT, `content/components/${item.name}.md`);
      const text = readFileSync(file, "utf8");
      const files = withNeeds(item, framework).flatMap((each) =>
        filesOf(each, framework),
      );
      for (const [, name] of text.matchAll(/`([a-z]\w+)`/g)) {
        const from = home.get(name!);
        if (!from || files.includes(from)) continue;
        expect(text, `${item.name} names ${name}`).toContain(`\`${from}\``);
        expect(text, `${item.name} names ${name}`).toMatch(/::shadcn add/);
      }
    }
  });
});

it("says in the Markdown of a page how to add the registry", async () => {
  const { served } = await buildDocs();
  for (const [file, namespace] of [
    ["docs/components/metric-card.md", "@brick"],
    ["docs/components/metric-card.effect.md", "@brick-effect"],
  ] as const) {
    const text = served.get(file)!;
    const add = text.indexOf(`registry add ${namespace}=https://`);
    expect(add).toBeGreaterThan(0);
    expect(
      text.indexOf(`shadcn@latest add ${namespace}/metric-card`),
    ).toBeGreaterThan(add);
  }
  // It makes every page of the docs, which takes a busy computer a while.
}, 30_000);
