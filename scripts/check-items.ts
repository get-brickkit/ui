/*
 * Runs every state of every item, and the worst data, in a real browser:
 *
 *   bun scripts/check-items.ts [--no-build] [--shots=<dir>]
 *
 * Each state has to say what its example says it does, pass axe, log nothing,
 * and fit a window 320 px wide.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { runAxe } from "./axe";
import { chromium, type Page } from "playwright";
import type { ItemState } from "../examples/define";
import { WORST } from "../examples/worst";
import { CATALOG } from "./catalog";
import { exampleOf, hasExample } from "./docs/samples";
import { ROOT } from "./registry";
import { serveStatic } from "./static-server";

const flags = process.argv.slice(2);
const shots = flags.find((flag) => flag.startsWith("--shots="))?.slice(8);
if (shots) mkdirSync(shots, { recursive: true });

const dist = join(ROOT, "dist/test");
if (!flags.includes("--no-build") || !existsSync(dist)) {
  const built = spawnSync(
    "bunx",
    ["vite", "build", "-c", "test/browser/vite.config.ts"],
    { cwd: ROOT, stdio: "inherit" },
  );
  if (built.status !== 0) process.exit(1);
}

const problems: string[] = [];
const server = serveStatic(dist, 5293);
const browser = await chromium.launch();
const address = (query: Record<string, string>) =>
  `http://localhost:5293/?${new URLSearchParams(query)}`;

/** What is in the page, as somebody would find it. */
async function read(page: Page) {
  return page.evaluate(() => {
    const root = document.getElementById("root")!;
    return {
      // `textContent`, so words cut off by an ellipsis count as well.
      text: root.textContent ?? "",
      sideways:
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    };
  });
}

async function expectState(
  page: Page,
  where: string,
  state: ItemState<unknown>,
) {
  const { text } = await read(page);
  const flat = text.replace(/\s+/g, " ");
  for (const each of state.shows) {
    if (!flat.includes(each)) problems.push(`${where} does not say "${each}"`);
  }
  for (const each of state.hides ?? []) {
    const button = page.getByRole("button", { name: each, exact: true });
    if ((await button.count()) > 0) {
      problems.push(`${where} still has the button "${each}"`);
    } else if (new RegExp(`(^|[^\\w])${each}([^\\w]|$)`).test(flat)) {
      problems.push(`${where} still says "${each}"`);
    }
  }
  for (const [names, usable] of [
    [state.buttons ?? [], true],
    [state.busy ?? [], false],
  ] as const) {
    for (const name of names) {
      const button = page.getByRole("button", { name, exact: true });
      if ((await button.count()) !== 1) {
        problems.push(`${where} has ${await button.count()} "${name}" buttons`);
      } else if ((await button.isEnabled()) !== usable) {
        problems.push(
          `${where}: "${name}" should ${usable ? "" : "not "}be usable`,
        );
      }
    }
  }
}

const examples = await Promise.all(
  CATALOG.filter(hasExample).map(
    async ({ name }) => [name, (await exampleOf(name)).states] as const,
  ),
);
let checked = 0;
for (const scheme of ["light", "dark"] as const) {
  const page = await browser.newPage({
    viewport: { width: 1200, height: 900 },
    // Otherwise axe measures the contrast of rows that are still fading in.
    reducedMotion: "reduce",
  });
  let where = "";
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") {
      problems.push(`${where} logged: ${message.text().slice(0, 300)}`);
    }
  });
  page.on("pageerror", (error) =>
    problems.push(`${where} threw: ${error.message}`),
  );
  const dark = scheme === "dark" ? { dark: "" } : {};
  const shoot = async (name: string) => {
    if (shots)
      await page.screenshot({ path: join(shots, `${name}-${scheme}.png`) });
  };
  const fits = async () => {
    const { sideways } = await read(page);
    if (sideways > 0) problems.push(`${where} is ${sideways}px too wide`);
  };

  for (const [item, states] of examples) {
    for (const state of states) {
      where = `${item} ${state.id} (${scheme})`;
      await page.goto(address({ item, state: state.id, ...dark }));
      await page.waitForSelector("#root > *");
      await expectState(page, where, state);
      if (where.startsWith("traffic-chart live")) {
        const tallest = await page
          .locator("[data-brick] i[style]")
          .evaluateAll((all) =>
            Math.max(...all.map((each) => each.getBoundingClientRect().height)),
          );
        if (tallest < 100) problems.push(`${where}: no bar over ${tallest}px`);
      }
      for (const issue of await runAxe(page)) {
        problems.push(`${where} axe: ${issue}`);
      }
      await page.setViewportSize({ width: 320, height: 700 });
      await fits();
      await shoot(`${item}-${state.id}`);
      await page.setViewportSize({ width: 1200, height: 900 });
      checked++;
    }
  }

  for (const [item, all] of Object.entries(WORST)) {
    for (const name of Object.keys(all)) {
      for (const width of [320, 1200]) {
        where = `${item} worst "${name}" at ${width} (${scheme})`;
        await page.setViewportSize({ width, height: 900 });
        await page.goto(address({ item, worst: name, ...dark }));
        await page.waitForSelector("#root > *");
        await fits();
        await shoot(`${item}-worst-${name.replaceAll(" ", "-")}-${width}`);
        checked++;
      }
    }
  }
  await page.close();
}

await browser.close();
await server.stop(true);
console.log(`${checked} states checked in a browser`);
if (problems.length > 0) {
  console.error(`${problems.length} problems\n${problems.join("\n")}`);
  process.exit(1);
}
