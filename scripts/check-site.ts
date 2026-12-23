/*
 * Checks the built site the way a visitor meets it, on a plain static server:
 *
 *   bun run build && bun scripts/check-site.ts [--shots=<dir>]
 *
 * Every page: status, title, description, canonical, axe, console, width.
 * Home: the boxes, the theme and the questions. Docs: search, menu, copy,
 * redirects.
 */
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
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
async function open(
  options: Parameters<typeof browser.newPage>[0] = {},
  theme?: "light" | "dark",
) {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    ...options,
  });
  page.setDefaultTimeout(10_000);
  if (theme) {
    await page.addInitScript(
      (choice) => localStorage.setItem("theme", choice),
      theme,
    );
  }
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
        const page = await open(
          {
            viewport: { width, height: width === 390 ? 844 : 900 },
            reducedMotion: "reduce",
          },
          scheme,
        );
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
    await page.getByPlaceholder("Search the docs").fill("contrast");
    await page.getByRole("option", { name: /Status colours/ }).waitFor();
    // The first Escape clears the text.
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    expect(
      await button.evaluate((each) => each === document.activeElement),
      "the focus is not back on the search button",
    );
    await page.keyboard.press("/");
    await page.getByPlaceholder("Search the docs").fill("existing");
    await page.getByRole("option", { name: /Add it to an existing/ }).waitFor();
    await page.keyboard.press("Enter");
    await page.waitForURL("**/docs/installation#add-it-to-an-existing-project");
    await page.waitForTimeout(400);
    const top = await page
      .locator("#add-it-to-an-existing-project")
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
  await page.getByRole("dialog").getByRole("link", { name: "Theming" }).click();
  await page.waitForURL("**/docs/theming");
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await page.close();
});

await step("package manager, copy page, skip link", async () => {
  const page = await open();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(`${base}/docs/mcp`);
  await page.getByRole("button", { name: "pnpm", exact: true }).first().click();
  await page.goto(`${base}/docs/installation`);
  await page.getByText("pnpm dlx shadcn@latest init").waitFor();
  await page.getByRole("button", { name: "Copy page" }).click();
  await page.getByRole("button", { name: "Copied" }).waitFor();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied.startsWith("# Installation"), "the page was not copied");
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

// Home

await step("home: sixteen numbered boxes, on a phone too", async () => {
  for (const width of [320, 1440]) {
    const page = await open({ viewport: { width, height: 844 } });
    await page.goto(base);
    const numbers = await page
      .locator("[data-box]")
      .evaluateAll((all) => all.map((each) => each.textContent).join());
    const all = Array.from({ length: 16 }, (_, index) => `Box ${index + 1}`);
    expect(numbers === all.join(), `the boxes are ${numbers}`);
    const wide = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(wide <= 0, `the home page is ${wide}px too wide at ${width}px`);
    await page.close();
  }
});

await step("home: the theme is chosen, and stays", async () => {
  const page = await open({ colorScheme: "light" });
  await page.goto(base);
  await page.waitForTimeout(500);
  const dark = () =>
    page.evaluate(() => document.documentElement.classList.contains("dark"));
  expect(await dark(), "a light system does not start dark");
  await page
    .getByRole("button", { name: "Switch between light and dark" })
    .click();
  expect(!(await dark()), "the page did not turn light");
  await page.reload();
  expect(!(await dark()), "the choice was gone after a reload");
  await page.close();
});

await step("home: questions open with a click and with a key", async () => {
  const page = await open();
  await page.goto(base);
  const questions = page.locator(".questions details");
  expect((await questions.count()) === 6, "there are not six questions");
  await page.getByText("What does it cost?").click();
  await page.getByText("under the MIT license").waitFor();
  await page.getByText("Does it work with my backend?").focus();
  await page.keyboard.press("Enter");
  await page.getByText("The components take plain props").waitFor();
  await page.close();
});

await browser.close();
await server.stop(true);
if (problems.length > 0) {
  console.error(`\n${problems.length} problems\n${problems.join("\n")}`);
  process.exit(1);
}
