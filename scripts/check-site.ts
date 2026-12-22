/*
 * Checks the built site the way a visitor meets it, on a plain static server:
 *
 *   bun run build && bun scripts/check-site.ts [--shots=<dir>]
 *
 * Every page: status, title, description, canonical, axe, console, width.
 * Home: every way to break the demo. Docs: search, menu, copy, redirects.
 */
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Page } from "playwright";
import { REGISTRY_ORIGIN } from "../registry/origin";
import { runAxe } from "./axe";
import { ROOT } from "./registry";
import { serveStatic } from "./static-server";

const shots = process.argv
  .find((flag) => flag.startsWith("--shots="))
  ?.slice("--shots=".length);
if (shots) mkdirSync(shots, { recursive: true });

const PORT = 5291;
const base = `http://localhost:${PORT}`;
const client = join(ROOT, "dist/client");
const server = serveStatic(client, PORT);
const browser = await chromium.launch();
const problems: string[] = [];
const expect = (ok: boolean, message: string) => {
  if (!ok) problems.push(message);
};

const paths = [
  ...readFileSync(join(client, "sitemap.xml"), "utf8").matchAll(
    /<loc>([^<]+)<\/loc>/g,
  ),
].map((match) => match[1]!.replace(REGISTRY_ORIGIN, ""));

/** A page that reports what goes wrong in it. */
async function open(options: Parameters<typeof browser.newPage>[0] = {}) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    ...options,
  });
  page.setDefaultTimeout(10_000);
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") {
      problems.push(`${page.url()} logged: ${message.text().slice(0, 400)}`);
    }
  });
  page.on("pageerror", (error) =>
    problems.push(`${page.url()} threw: ${error.message}`),
  );
  return page;
}

async function step(name: string, run: () => Promise<void>) {
  try {
    await run();
    console.log(`ok: ${name}`);
  } catch (error) {
    problems.push(`${name}: ${(error as Error).message.split("\n")[0]}`);
  }
}

// Every page

const seen = { title: new Set<string>(), description: new Set<string>() };
await step(
  `${paths.length} pages, in light and dark, wide and narrow`,
  async () => {
    for (const scheme of ["light", "dark"] as const) {
      for (const width of [1440, 390]) {
        const page = await open({
          viewport: { width, height: width === 390 ? 844 : 900 },
          colorScheme: scheme,
          reducedMotion: "reduce",
        });
        for (const path of paths) {
          const where = `${path} (${scheme}, ${width})`;
          const response = await page.goto(base + path);
          expect(
            response?.status() === 200,
            `${where} is ${response?.status()}`,
          );
          await page.waitForTimeout(path === "/" ? 1500 : 250);
          const facts = await page.evaluate(() => ({
            title: document.title,
            description: document
              .querySelector('meta[name="description"]')
              ?.getAttribute("content"),
            canonical: document
              .querySelector('link[rel="canonical"]')
              ?.getAttribute("href"),
            h1: document.querySelectorAll("h1").length,
            sideways:
              document.documentElement.scrollWidth -
              document.documentElement.clientWidth,
          }));
          expect(
            facts.sideways <= 0,
            `${where} is ${facts.sideways}px too wide`,
          );
          if (scheme === "light" && width === 1440) {
            expect(facts.h1 === 1, `${where} has ${facts.h1} h1`);
            expect(
              facts.canonical?.replace(/\/$/, "") ===
                `${REGISTRY_ORIGIN}${path}`.replace(/\/$/, ""),
              `${where} has the canonical ${facts.canonical}`,
            );
            for (const key of ["title", "description"] as const) {
              const value = facts[key] ?? "";
              expect(value !== "", `${where} has no ${key}`);
              expect(!seen[key].has(value), `${where} shares its ${key}`);
              seen[key].add(value);
            }
          }
          for (const issue of await runAxe(page)) {
            problems.push(`${where} axe: ${issue}`);
          }
          if (shots) {
            const name =
              path === "/" ? "home" : path.slice(1).replaceAll("/", "-");
            await page.screenshot({
              path: join(shots, `${name}-${width}-${scheme}.png`),
              fullPage: true,
            });
          }
        }
        await page.close();
      }
    }
  },
);

await step("every page works without JavaScript", async () => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  for (const path of paths) {
    await page.goto(base + path);
    const words = (await page.locator("main").innerText()).length;
    expect(words > 150, `${path} has almost no text in its HTML`);
  }
  await page.close();
});

await step("Markdown, llms.txt, 404 and the /docs redirect", async () => {
  for (const path of paths.filter((each) => each !== "/")) {
    const response = await fetch(`${base}${path}.md`);
    const text = await response.text();
    expect(response.ok && text.startsWith("# "), `${path}.md is missing`);
  }
  const llms = await (await fetch(`${base}/llms.txt`)).text();
  for (const path of paths.filter((each) => each !== "/")) {
    expect(llms.includes(`${path}.md`), `llms.txt does not list ${path}`);
  }
  const page = await browser.newPage();
  const missing = await page.goto(`${base}/docs/nothing-here`);
  expect(missing?.status() === 404, "an unknown page is not a 404");
  await page.getByRole("heading", { name: "Page not found" }).waitFor();
  await page.goto(`${base}/docs`);
  await page.waitForURL("**/docs/installation");
  await page.close();
});

// The docs

await step(
  "search opens, finds a heading, and gives the focus back",
  async () => {
    const page = await open();
    await page.goto(`${base}/docs/theming`);
    const button = page.getByRole("button", { name: "Search the docs" });
    await button.focus();
    // The shortcut needs the page's script.
    await page.waitForTimeout(500);
    await page.keyboard.press("ControlOrMeta+k");
    await page.getByPlaceholder("Search the docs").fill("status col");
    await page.getByRole("option", { name: /Status colours/ }).waitFor();
    // A word that is only in the text of a section.
    await page.getByPlaceholder("Search the docs").fill("gap");
    await page.getByRole("option", { name: /An event is missing/ }).waitFor();
    // The first Escape clears the text.
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    expect(
      await button.evaluate((each) => each === document.activeElement),
      "the focus is not back on the search button",
    );
    await page.keyboard.press("/");
    await page.getByPlaceholder("Search the docs").fill("through a refresh");
    await page.getByRole("option", { name: /Keep a run/ }).waitFor();
    await page.keyboard.press("Enter");
    await page.waitForURL("**/docs/event-stream#keep-a-run-through-a-refresh");
    await page.waitForTimeout(400);
    const top = await page
      .locator("#keep-a-run-through-a-refresh")
      .evaluate((each) => each.getBoundingClientRect().top);
    expect(top >= 56 && top < 120, `the heading is at ${top}px after a jump`);
    await page.close();
  },
);

await step("the menu on a phone, and the focus after it", async () => {
  const page = await open({ viewport: { width: 390, height: 844 } });
  await page.goto(`${base}/docs/installation`);
  const button = page.getByRole("button", { name: "Docs pages" });
  await button.click();
  await page.getByRole("dialog").waitFor();
  await page.waitForTimeout(500);
  if (shots) {
    await page.screenshot({ path: join(shots, "menu-390-light.png") });
  }
  await page.keyboard.press("Escape");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  expect(
    await button.evaluate((each) => each === document.activeElement),
    "the focus is not back on the menu button",
  );
  await button.click();
  await page
    .getByRole("dialog")
    .getByRole("link", { name: "Eval table" })
    .click();
  await page.waitForURL("**/docs/components/eval-table");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.close();
});

await step("package manager, copy page, manual files, skip link", async () => {
  const page = await open();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(`${base}/docs/components/tool-call`);
  await page.getByRole("button", { name: "pnpm", exact: true }).first().click();
  await page.goto(`${base}/docs/installation`);
  await page.getByText("pnpm dlx shadcn@latest init").waitFor();
  await page.getByRole("button", { name: "Copy page" }).click();
  await page.getByRole("button", { name: "Copied" }).waitFor();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied.startsWith("# Installation"), "the page was not copied");
  await page.goto(`${base}/docs/components/tool-call`);
  await page.getByText("Manual", { exact: true }).click();
  await page.getByText("brick/core/run-state.ts").click();
  await page.getByText("reduceRun").first().waitFor();
  await page.reload();
  await page.keyboard.press("Tab");
  const focused = await page.evaluate(
    () => document.activeElement?.textContent,
  );
  expect(focused === "Skip to the content", `Tab first goes to ${focused}`);
  await page.close();
});

await step("every state of every preview can be chosen", async () => {
  const page = await open();
  for (const path of paths.filter((each) => /components\/./.test(each))) {
    await page.goto(base + path);
    const states = page.getByRole("group", { name: "State" });
    for (const state of await states.getByRole("button").all()) {
      await state.click();
      expect(
        (await state.getAttribute("aria-pressed")) === "true",
        `${path}: a state cannot be chosen`,
      );
    }
  }
  await page.close();
});

// The demo

const screen = (page: Page) => page.locator("[data-brick=agent-run-screen]");
const say = (page: Page, text: string | RegExp) =>
  page.getByText(text).first().waitFor({ timeout: 15_000 });
const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();

async function pendingDemo(options?: Parameters<typeof open>[0]) {
  const page = await open(options);
  await page.goto(base);
  await page
    .getByRole("button", { name: "Approve", exact: true })
    .waitFor({ timeout: 15_000 });
  return page;
}
/** Everything a finished run shows, apart from its times. */
const outcome = async (page: Page) => {
  await page.locator("[data-run=finished]").waitFor({ timeout: 60_000 });
  return page.locator("[data-slot=waterfall-row-header]").allInnerTexts();
};

let clean: string[] = [];
await step("home: approve, and the screen does not move", async () => {
  const page = await pendingDemo();
  const place = () =>
    page.evaluate(() => {
      const of = (name: string) => {
        const { top, height } = document
          .querySelector(`[data-brick=${name}]`)!
          .getBoundingClientRect();
        return [top, height].map(Math.round).join("+");
      };
      return {
        screen: of("agent-run-screen"),
        timeline: of("run-timeline"),
        page: document.documentElement.scrollHeight,
      };
    });
  const before = await place();
  await page
    .getByRole("button", { name: "Approve", exact: true })
    .dblclick({ delay: 20 });
  await page.locator("[data-brick=approval-record]").waitFor();
  const after = await place();
  expect(
    JSON.stringify(before) === JSON.stringify(after),
    `deciding moved the screen: ${JSON.stringify([before, after])}`,
  );
  await say(page, /Approved by you\./);
  clean = await outcome(page);
  expect(clean.length === 8, `a clean run has ${clean.length} rows`);
  await page.close();
});

await step("home: a dropped connection", async () => {
  const page = await pendingDemo();
  await press(page, "Drop the connection");
  await say(page, "Reconnecting");
  await say(page, "Last seen running");
  await say(page, /Dropped\. The connection was reset\./);
  await page.locator("[data-connection=live]").waitFor({ timeout: 15_000 });
  await say(page, /Connected, and asked for events after \d+\./);
  await press(page, "Approve");
  expect(
    JSON.stringify(await outcome(page)) === JSON.stringify(clean),
    "a drop changed how the run ends",
  );
  await page.close();
});

await step("home: events twice and out of order", async () => {
  const page = await pendingDemo();
  await page.getByText("Every event twice").click();
  await page.getByText("Out of order").click();
  await press(page, "Approve");
  await say(page, /duplicates? ignored/);
  await say(page, /held back, waiting for \d+/);
  expect(
    JSON.stringify(await outcome(page)) === JSON.stringify(clean),
    "bad delivery changed how the run ends",
  );
  await page.close();
});

await step("home: a refresh in the middle of a tool call", async () => {
  const page = await pendingDemo();
  await press(page, "Approve");
  await say(page, "Attempt 1 is running");
  await press(page, "Refresh the page");
  await say(page, "Loading the run");
  await page.locator("[data-connection=live]").waitFor({ timeout: 15_000 });
  await say(page, "Attempt 1 is running");
  expect(
    JSON.stringify(await outcome(page)) === JSON.stringify(clean),
    "a refresh changed how the run ends",
  );
  await page.close();
});

await step("home: a failed attempt is retried", async () => {
  const page = await pendingDemo();
  await press(page, "Approve");
  await say(page, "Attempt 1 is running");
  await press(page, "Fail an attempt");
  await say(page, /Retrying in 0:0\d/);
  await say(page, "503 Service Unavailable from deploys.internal");
  await say(page, "Attempt 2 is running");
  await outcome(page);
  await say(page, "4 tool calls, with 1 retry.");
  await page.close();
});

await step("home: approved from another tab", async () => {
  const page = await pendingDemo();
  await press(page, "Approve from another tab");
  await say(page, /Dana approved this while you were looking\./);
  await press(page, "Put this record away");
  await page
    .locator("[data-brick=approval-record]")
    .waitFor({ state: "detached" });
  await page.close();
});

await step("home: denied, on a phone, with one row of buttons", async () => {
  const page = await pendingDemo({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  const boxes = await Promise.all(
    ["Deny", "Approve"].map((name) =>
      page.getByRole("button", { name, exact: true }).boundingBox(),
    ),
  );
  const [deny, approve] = boxes;
  expect(deny!.y === approve!.y, "Deny and Approve are not on one row");
  expect(Math.abs(deny!.width - approve!.width) < 1, "they differ in width");
  expect(approve!.height >= 44, `Approve is ${approve!.height}px tall`);
  await page.getByLabel("Reason (optional)").fill("Not during the sale");
  await page.getByRole("button", { name: "Deny", exact: true }).tap();
  await say(page, /Denied by you\. Reason: Not during the sale/);
  await page.locator("[data-run=finished]").waitFor({ timeout: 20_000 });
  await say(page, /I left 4f2a91c in place/);
  await screen(page).waitFor();
  await page.close();
});

await browser.close();
await server.stop(true);
if (problems.length > 0) {
  console.error(`\n${problems.length} problems\n${problems.join("\n")}`);
  process.exit(1);
}
