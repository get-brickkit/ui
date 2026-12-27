/*
 * Checks the built site the way a visitor meets it, on a plain static server:
 *
 *   bun run build && bun scripts/check-site.ts [--shots=<dir>] [--name=<part of a step>]
 *
 * Every page: status, title, description, canonical, axe, console, width.
 * Home: the six request components on one stream, the boxes, the theme and the
 * questions. Docs: search, menu, copy, redirects, and all of it for Effect.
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

const client = join(ROOT, "dist/client");
const server = serveStatic(client);
const base = server.url.origin;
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

const docs = paths.filter((each) => each.startsWith("/docs/"));
const kits = paths.filter((each) => each.startsWith("/kits/"));
const isComponent = (path: string) => /components\/./.test(path);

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
  // The check does not need the server that counts the visits.
  await page.route("https://unami.rega.run/**", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: "window.trackers = (window.trackers ?? 0) + 1",
    }),
  );
  if (theme) {
    await page.addInitScript(
      (choice) => localStorage.setItem("theme", choice),
      theme,
    );
  }
  page.on("console", (message) => {
    // Chromium without a GPU copies the canvas of the field, and warns about it.
    if (message.text().includes("GPU stall due to ReadPixels")) return;
    // An unknown address, which the host answers with 404.html.
    const { url } = message.location();
    if (url === page.url() && message.text().includes("status of 404")) return;
    if (message.type() === "error" || message.type() === "warning") {
      problems.push(`${page.url()} logged: ${message.text().slice(0, 400)}`);
    }
  });
  page.on("pageerror", (error) =>
    problems.push(`${page.url()} threw: ${error.message}`),
  );
  return page;
}

/** Waits until React has taken the page over, and only one version is left. */
const oneVersion = (page: Page) =>
  page.waitForFunction(
    () =>
      document.querySelectorAll("article.docs-body").length === 1 &&
      document.querySelector("[aria-checked=true], .gallery") !== null,
  );

const named = process.argv
  .find((flag) => flag.startsWith("--name="))
  ?.slice("--name=".length);
async function step(name: string, run: () => Promise<void>) {
  if (named && !name.includes(named)) return;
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

await step("a visit is counted once on every page", async () => {
  const page = await open();
  await page.goto(`${base}/`);
  const nav = page.getByRole("navigation", { name: "Main" });
  for (const name of ["Kits", "Docs", "Components"]) {
    await nav.getByRole("link", { name }).click();
    await page.waitForURL(name === "Kits" ? "**/kits" : "**/docs/**");
  }
  await page.waitForTimeout(300);
  const trackers = await page.evaluate("window.trackers");
  expect(trackers === 1, `${trackers} trackers count`);
  await page.close();
});

await step("every page works without JavaScript", async () => {
  const page = await open({ javaScriptEnabled: false });
  for (const path of paths) {
    await page.goto(base + path);
    const words = (await page.locator("main").innerText()).length;
    expect(words > 150, `${path} has almost no text in its HTML`);
  }
  // Nothing can read the choice then, so it is React, and all of it.
  await page.goto(`${base}/docs/components/request-log?framework=effect`);
  const text = await page.locator("main").innerText();
  expect(
    text.includes("@brick/request-log") && text.includes("onClearFilters"),
    "the page for React is not complete",
  );
  expect(!/@brick-effect|canClearFilters/.test(text), "it shows Effect too");
  expect(
    await page.locator(".stage").getByRole("listbox").isVisible(),
    "no preview",
  );
  await page.close();
});

await step("Markdown, llms.txt, 404 and the /docs redirect", async () => {
  const llms = await (await fetch(`${base}/llms.txt`)).text();
  for (const path of [...docs, "/kits", ...kits]) {
    for (const file of [`${path}.md`, `${path}.effect.md`]) {
      const response = await fetch(base + file);
      const text = await response.text();
      expect(response.ok && text.startsWith("# "), `${file} is missing`);
      expect(!text.includes("\n::"), `${file} has a directive in it`);
      expect(
        !text.includes(file.endsWith(".effect.md") ? "@brick/" : "effect/ui"),
        `${file} is about the other version`,
      );
      expect(llms.includes(`${file})`), `llms.txt does not list ${file}`);
    }
  }
  const page = await open({}, "light");
  const dark = () =>
    page.evaluate(() => document.documentElement.classList.contains("dark"));
  for (const path of ["/nothing-here", "/docs/nothing-here?a=b#c"]) {
    const missing = await page.goto(base + path);
    expect(missing?.status() === 404, `${path} is not a 404`);
    await page.getByRole("heading", { name: "Page not found" }).waitFor();
    // The menu of the phone and the theme need the page's script.
    await page.getByRole("button", { name: "Search the docs" }).click();
    await page.getByPlaceholder("Search the docs").waitFor();
    await page.keyboard.press("Escape");
    expect(!(await dark()), `${path} turns a light visitor dark`);
    expect(page.url() === base + path, `${path} went to ${page.url()}`);
    await page.getByRole("link", { name: "Go to the home page" }).click();
    await page.locator(".wall").waitFor();
    await page.goBack();
    await page.getByRole("heading", { name: "Page not found" }).waitFor();
  }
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

await step("search shows the keys of the system, from the start", async () => {
  for (const [platform, key] of [
    ["Win32", "Ctrl"],
    ["Linux x86_64", "Ctrl"],
    ["MacIntel", "⌘"],
  ] as const) {
    const page = await open();
    await page.addInitScript(
      (name) => Object.defineProperty(navigator, "platform", { value: name }),
      platform,
    );
    // The page as it is before React, and then with it.
    await page.route(`${base}/**/*.js`, async (route) => {
      await new Promise((done) => setTimeout(done, 1500));
      await route.continue();
    });
    const look = () =>
      page
        .locator(".search-button kbd")
        .first()
        .evaluate((each) => {
          const after = getComputedStyle(each, "::after").content;
          const icon = each.querySelector("svg");
          const { left, width } = each.getBoundingClientRect();
          return {
            key: icon?.checkVisibility()
              ? "⌘"
              : after.startsWith('"Ctrl"')
                ? "Ctrl"
                : each.textContent,
            seen: getComputedStyle(each).visibility,
            place: `${Math.round(left)} ${Math.round(width)}`,
          };
        });
    await page.goto(`${base}/docs/theming`, { waitUntil: "commit" });
    await page.locator(".site-footer").waitFor();
    await page.evaluate(() => document.fonts.ready);
    const first = await look();
    expect(
      first.key === key && first.seen === "visible",
      `${platform} starts with ${first.key}, ${first.seen}`,
    );
    await page.locator(".search-button kbd.invisible").waitFor({
      state: "detached",
    });
    const then = await look();
    expect(
      JSON.stringify(then) === JSON.stringify(first),
      `${platform} goes from ${JSON.stringify(first)} to ${JSON.stringify(then)}`,
    );
    await page.close();
  }
});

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
  const copy = page.getByRole("button", { name: "Copy page" });
  const width = async () => (await copy.boundingBox())!.width;
  const before = await width();
  await copy.click();
  await page.getByText("Copied", { exact: true }).waitFor();
  expect((await width()) === before, "the copy button changes its width");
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

await step("the page menus, with the keys", async () => {
  const page = await open();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto(`${base}/docs/mcp?framework=effect`);
  await page.locator("article[data-version=effect]").waitFor();
  const read = page.getByRole("button", { name: "More ways to read" });
  await read.focus();
  await page.keyboard.press("ArrowDown");
  const items = page.getByRole("menuitem");
  await items.first().waitFor();
  const links = await items.evaluateAll((all) =>
    all.map((each) => `${each.textContent} ${each.getAttribute("href")}`),
  );
  const file = `${REGISTRY_ORIGIN}/docs/mcp.effect.md`;
  expect(links.length === 6, `there are ${links.length} ways to read it`);
  expect(
    links[0] === "View as Markdown /docs/mcp.effect.md",
    `the first one is ${links[0]}`,
  );
  for (const link of links.slice(1)) {
    const asks = decodeURIComponent(link.replaceAll("+", " "));
    expect(
      asks.includes(`Read ${file}, I want to ask questions about it.`),
      `${link} does not ask about the page`,
    );
  }
  await page.keyboard.press("ArrowDown");
  const chosen = () =>
    page.locator("[role=menuitem][data-highlighted]").innerText();
  expect((await chosen()) === "Open in ChatGPT", `Down is ${await chosen()}`);
  await page.keyboard.press("Escape");
  await items.first().waitFor({ state: "hidden" });
  expect(
    await read.evaluate((each) => each === document.activeElement),
    "the focus is not back on the button",
  );
  await page.getByRole("button", { name: "Share this page" }).click();
  await page.getByRole("menuitem", { name: "Copy link" }).click();
  await page.getByRole("menuitem", { name: "Copied" }).waitFor();
  await page.getByRole("menu").waitFor({ state: "hidden" });
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(
    copied === `${REGISTRY_ORIGIN}/docs/mcp?framework=effect`,
    `the link is ${copied}`,
  );
  await page.close();
});

await step("manual: the file first, and the others open", async () => {
  const page = await open();
  await page.goto(`${base}/docs/components/request-log`);
  await oneVersion(page);
  await page.getByText("Manual", { exact: true }).click();
  const code = (name: string) =>
    page.locator("figure", { hasText: `components/brick/${name}` });
  const main = code("request-log.tsx").first();
  const height = async () => (await main.boundingBox())!.height;
  await main.getByText("use client").waitFor();
  const folded = await height();
  await main
    .getByRole("button", { name: /^Expand/ })
    .first()
    .click();
  expect((await height()) > folded * 2, "the file did not expand");
  await main.getByRole("button", { name: /^Collapse/ }).click();
  expect((await height()) === folded, "the file did not collapse");
  const other = code("core/requests.ts");
  expect(!(await other.locator("pre").isVisible()), "a helper starts open");
  await other.getByRole("button", { name: /^Expand/ }).click();
  await other.locator("pre").waitFor();
  await page.getByText("--brick-waiting").first().waitFor();
  await page.close();
});

await step("every state of every preview can be chosen", async () => {
  const page = await open();
  for (const path of paths.filter(isComponent)) {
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

await step(
  "smooth charts: chosen once, for the site and the next visit",
  async () => {
    const page = await open();
    await page.goto(`${base}/docs/components/traffic-chart`);
    const charts = page.getByRole("group", { name: "Charts" });
    await charts.getByRole("button", { name: "Smooth" }).click();
    await page.getByText('data-dither="off"').waitFor();
    const bar = () =>
      page
        .locator("[data-brick=traffic-chart] .border-t-2:visible")
        .first()
        .evaluate((each) => getComputedStyle(each).maskImage);
    expect((await bar()) === "none", `a bar has ${await bar()}`);
    // Before any script of the page has run, too.
    await page.goto(`${base}/kits/requests`, { waitUntil: "commit" });
    await page.locator("[data-brick=traffic-chart]").first().waitFor();
    expect((await bar()) === "none", "the next page starts with textures");
    await charts.getByRole("button", { name: "Dithered" }).click();
    expect((await bar()).includes("url("), "the texture does not come back");
    await page.goto(`${base}/docs/components/request-form`);
    await page.getByRole("heading", { name: "Request form" }).waitFor();
    expect((await charts.count()) === 0, "a page without a texture has it");
    await page.close();
  },
);

// The docs for Effect

/** Waits until the text is the one for Effect, and Effect has drawn the item. */
const drawnByEffect = (page: Awaited<ReturnType<typeof open>>) =>
  page
    .locator("article[data-version=effect] [data-effect=here]")
    .waitFor({ state: "attached" });

await step("effect: the tabs change the page, and stay", async () => {
  const page = await open();
  const tabs = page.getByRole("radiogroup", { name: "Framework" });
  const pick = (name: string) => tabs.getByRole("radio", { name }).click();
  const command = page.getByText(/shadcn@latest add @brick\S*\/request-log$/);
  await page.goto(`${base}/docs/components/request-log`);
  await oneVersion(page);
  expect(/@brick\//.test(await command.innerText()), "it starts with Effect");
  await page.getByText("onClearFilters", { exact: true }).waitFor();
  const place = async () => JSON.stringify(await tabs.boundingBox());
  const before = await place();
  await pick("Effect");
  await drawnByEffect(page);
  expect((await place()) === before, "the tabs moved");
  expect((await tabs.boundingBox())!.height >= 48, "the tabs are too low");
  await page.keyboard.press("ArrowLeft");
  await page.locator("article[data-version=react]").waitFor();
  await page.keyboard.press("ArrowRight");
  await drawnByEffect(page);
  const here = page.locator(".sidebar [aria-current=page]");
  expect((await here.innerText()) === "Request log", "no page is marked");
  expect(page.url().endsWith("?framework=effect"), `it is at ${page.url()}`);
  expect(/@brick-effect\//.test(await command.innerText()), "not its command");
  await page.getByText("canClearFilters", { exact: true }).first().waitFor();
  await page.getByText("example.ts", { exact: true }).waitFor();
  await page.getByText("Manual", { exact: true }).click();
  await page.getByText(/effect@4\.\d+\.\d+/).waitFor();
  const file = page.locator("figure", {
    hasText: "components/brick/request-log.ts",
  });
  await file.first().getByText("effect/ui/html").first().waitFor();
  await page.getByRole("link", { name: "Theming" }).first().click();
  await page.waitForURL("**/docs/theming?framework=effect");
  await page.getByText("--dither-cell: 3px").waitFor();
  await page.reload();
  await page.getByText("--dither-cell: 3px").waitFor();
  // An address that names a version wins over the choice of last time.
  await page.goto(`${base}/docs/mcp?framework=react`);
  await page.getByText("which items @brick has").waitFor();
  expect(page.url() === `${base}/docs/mcp`, `it is at ${page.url()}`);
  // One that names something else is an address without one.
  await page.goto(`${base}/docs/mcp?framework=svelte&from=mail`);
  await page.getByText("which items @brick has").waitFor();
  await page.waitForURL(`${base}/docs/mcp?from=mail`);
  // The home page has no versions.
  await pick("Effect");
  await page.waitForURL(
    ({ search }) =>
      search.includes("framework=effect") && search.includes("from=mail"),
  );
  await page.getByRole("link", { name: "Brick UI home" }).click();
  await page.locator(".wall").waitFor();
  await page.waitForTimeout(200);
  expect(page.url() === `${base}/`, `home is at ${page.url()}`);
  await page.goto(`${base}/docs/mcp?framework=react`);
  await page.waitForURL(`${base}/docs/mcp`);
  // The gallery is the same in both.
  await page.goto(`${base}/docs/components`);
  expect((await tabs.count()) === 0, "the gallery has tabs");
  await page.close();
});

/** What a visitor sees of the versions, in every frame from the first one on. */
declare const frames: string[];
declare const shifts: string[];
const watchFrames = () => {
  const seen: string[] = [];
  const moved: string[] = [];
  Object.assign(window, { frames: seen, shifts: moved });
  const visible = (each: Element) =>
    each.checkVisibility({ visibilityProperty: true });
  const look = () => {
    const tabs = [...document.querySelectorAll("[data-tab]")];
    const marked = tabs.filter(
      (each) => getComputedStyle(each).boxShadow !== "none",
    );
    const texts = [...document.querySelectorAll("[data-version]")];
    const item = document.querySelectorAll(".stage [data-brick]");
    const now = [
      `tab ${marked.map((each) => each.getAttribute("data-tab"))}`,
      `checked ${tabs.filter((each) => each.ariaChecked === "true").map((each) => each.getAttribute("data-tab"))}`,
      `text ${[...new Set(texts.filter(visible).map((each) => each.getAttribute("data-version")))]}`,
      `item ${[...item].filter(visible).map((each) => (each.closest("[data-effect]") ? "effect" : "react"))}`,
    ].join(", ");
    // The parser may still be before the tabs, and then there is nothing yet.
    if (tabs.length > 1 && seen.at(-1) !== now) seen.push(now);
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      const { value } = entry as PerformanceEntry & { value: number };
      // The scripts come after two seconds. Before that, a font can be late.
      if (value > 0.001 && entry.startTime > 1000) moved.push(value.toFixed(4));
    }
  }).observe({ type: "layout-shift", buffered: true });
};

await step(
  "effect: a slow page shows the right version from its first frame",
  async () => {
    const item = "/docs/components/request-log";
    const cases = [
      // The stored choice, the address, and the version it has to be.
      [null, `${item}?framework=effect`, "effect"],
      ["effect", item, "effect"],
      ["react", `${item}?framework=effect`, "effect"],
      ["effect", `${item}?framework=react`, "react"],
      ["react", item, "react"],
      [null, item, "react"],
      ["effect", "/docs/installation", "effect"],
      ["effect", "/kits/api", "effect"],
      [null, "/kits/requests?framework=effect", "effect"],
    ] as const;
    const check = async (
      page: Awaited<ReturnType<typeof open>>,
      where: string,
      right: string,
      hasItem: boolean,
    ) => {
      await page.waitForFunction(() => frames.length > 0);
      const [first] = await page.evaluate(() => frames);
      const early = `tab ${right}, checked , text ${right}, item ${right === "react" && hasItem ? "react" : ""}`;
      expect(first === early, `${where} starts with "${first}"`);
      if (right === "effect" && hasItem) await drawnByEffect(page);
      else {
        await page.waitForFunction(
          (tab) =>
            document.querySelector(`[data-tab=${tab}]`)?.ariaChecked === "true",
          right,
        );
      }
      await page.waitForTimeout(300);
      const { all, moves } = await page.evaluate(() => ({
        all: frames,
        moves: shifts,
      }));
      const wrong = right === "effect" ? "react" : "effect";
      const bad = all.filter((each) => each.includes(wrong));
      expect(bad.length === 0, `${where} showed "${bad[0]}"`);
      const last = `tab ${right}, checked ${right}, text ${right}, item ${hasItem ? right : ""}`;
      expect(all.at(-1) === last, `${where} ends with "${all.at(-1)}"`);
      expect(moves.length === 0, `${where} jumps by ${moves}`);
      const read = await page.locator(".toc [aria-current]").count();
      expect(read === 0, `${where} marks a heading at the top of the page`);
    };
    const slow = async () => {
      const page = await open();
      // Four seconds of it are ours, and a busy computer adds its own.
      page.setDefaultTimeout(30_000);
      await page.route(`${base}/**/*.js`, async (route) => {
        await new Promise((done) => setTimeout(done, 2000));
        await route.continue();
      });
      await page.addInitScript(watchFrames);
      return page;
    };
    for (const [stored, path, right] of cases) {
      const page = await slow();
      const where = `${path} with ${stored} stored`;
      // A page of the site that has no scripts to wait for.
      await page.goto(`${base}/llms.txt`);
      if (stored) {
        await page.evaluate(
          (choice) => localStorage.setItem("framework", choice),
          stored,
        );
      }
      const hasItem = path.includes("components/");
      await page.goto(base + path, { waitUntil: "commit" });
      await page.locator(".site-footer").waitFor();
      if (shots) {
        const name = path.slice(6).replaceAll(/\W+/g, "-");
        await page.screenshot({
          path: join(shots, `first-${name}-stored-${stored}.png`),
        });
      }
      await check(page, where, right, hasItem);
      await page.reload({ waitUntil: "commit" });
      await page.locator(".site-footer").waitFor();
      await check(page, `${where}, again`, right, hasItem);
      await page.close();
    }

    // A heading in the address does not wait for the scripts either.
    // The font comes after the jump, and makes the text above it shorter.
    const existing = "add-it-to-an-existing-project";
    for (const [address, selector] of [
      [
        `/docs/installation?framework=effect#${existing}`,
        `[data-version=effect] #${existing}`,
      ],
      [`/docs/installation#${existing}`, `[data-version=react] #${existing}`],
      // A page that is the same in both.
      ["/docs/components#requests", "#requests"],
    ] as const) {
      const deep = await slow();
      await deep.setViewportSize({ width: 390, height: 300 });
      await deep.route("**/*.woff2", async (route) => {
        await new Promise((done) => setTimeout(done, 400));
        await route.continue();
      });
      await deep.goto(base + address, { waitUntil: "commit" });
      const top = () =>
        deep
          .locator(selector)
          .evaluate((each) => each.getBoundingClientRect().top);
      await deep.locator(".site-footer").waitFor();
      await deep.waitForTimeout(1200);
      const early = await top();
      expect(
        early >= 56 && early < 120,
        `${address} starts with the heading at ${early}px`,
      );
      await oneVersion(deep);
      await deep.waitForTimeout(300);
      expect((await top()) === early, `${address} went to ${await top()}px`);
      await deep.close();
    }

    // The command for the reader's package manager, from the first frame too.
    const shop = await slow();
    await shop.goto(`${base}/llms.txt`);
    await shop.evaluate(() => localStorage.setItem("package-manager", "pnpm"));
    await shop.addInitScript(() => {
      const seen: string[] = [];
      Object.assign(window, { commands: seen });
      const look = () => {
        const box = document.querySelector("figure:has([data-manager-tab])");
        if (box) {
          const now = [
            ...[...box.querySelectorAll("pre code")]
              .filter((each) => each.checkVisibility())
              .map((each) => each.textContent!.split(" ")[0]),
            ...[...box.querySelectorAll("[data-manager-tab]")]
              .filter((each) => getComputedStyle(each).fontWeight === "500")
              .map((each) => each.textContent),
          ].join();
          if (seen.at(-1) !== now) seen.push(now);
        }
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await shop.goto(`${base}/docs/installation`, { waitUntil: "commit" });
    await shop
      .locator("[data-manager-tab=pnpm][aria-pressed=true]")
      .first()
      .waitFor();
    await shop.waitForTimeout(300);
    const shown = await shop.evaluate(
      () => (window as unknown as { commands: string[] }).commands,
    );
    expect(
      shown.join("; ") === "pnpm,pnpm",
      `the command is ${shown.join("; ")}`,
    );
    await shop.close();

    // From page to page, and then a reload there.
    const page = await slow();
    await page.goto(`${base}${item}?framework=effect`);
    await drawnByEffect(page);
    await page.evaluate(() => (frames.length = 0));
    await page.getByRole("link", { name: "Metric card" }).first().click();
    await page.waitForURL("**/metric-card?framework=effect");
    await drawnByEffect(page);
    const between = await page.evaluate(() => frames.join("; "));
    expect(!between.includes("react"), `from page to page: ${between}`);
    await page.reload({ waitUntil: "commit" });
    await page.locator(".site-footer").waitFor();
    await check(page, "a reload after going there", "effect", true);
    await page.close();
  },
);

await step(
  "effect: every page and state, in light and dark, wide and narrow",
  async () => {
    for (const scheme of ["light", "dark"] as const) {
      for (const width of [1440, 320]) {
        const page = await open(
          { viewport: { width, height: 900 }, reducedMotion: "reduce" },
          scheme,
        );
        for (const path of docs) {
          const where = `${path} (effect, ${scheme}, ${width})`;
          await page.goto(`${base}${path}?framework=effect`);
          await oneVersion(page);
          const states = page.getByRole("group", { name: "State" });
          for (const state of await states.getByRole("button").all()) {
            await state.click();
            await drawnByEffect(page);
          }
          const sideways = await page.evaluate(
            () =>
              document.documentElement.scrollWidth -
              document.documentElement.clientWidth,
          );
          expect(sideways <= 0, `${where} is ${sideways}px too wide`);
          for (const issue of await runAxe(page)) {
            problems.push(`${where} axe: ${issue}`);
          }
          if (shots) {
            const name = path.slice(1).replaceAll("/", "-");
            await page.screenshot({
              path: join(shots, `${name}-${width}-${scheme}-effect.png`),
              fullPage: true,
            });
          }
        }
        await page.close();
      }
    }
  },
);

await step("effect: search, and a heading in the address", async () => {
  const page = await open();
  await page.goto(`${base}/docs/installation?framework=effect`);
  await page.getByText("exactOptionalPropertyTypes").waitFor();
  await oneVersion(page);
  await page.keyboard.press("ControlOrMeta+k");
  await page
    .getByPlaceholder("Search the docs")
    .fill("exactOptionalPropertyTypes");
  await page.getByRole("option", { name: /Set up a project/ }).waitFor();
  const id = "add-it-to-an-existing-project";
  await page.goto(`${base}/docs/theming`);
  await page.goto(`${base}/docs/installation#${id}`);
  await page.getByText("exactOptionalPropertyTypes").waitFor();
  await oneVersion(page);
  const top = async (heading: string) =>
    page
      .locator(`#${heading}`)
      .evaluate((each) => each.getBoundingClientRect().top);
  const near = async (heading: string, when: string) => {
    await page.waitForTimeout(400);
    const at = await top(heading);
    expect(at >= 56 && at < 120, `${when}, ${heading} is at ${at}px`);
  };
  await near(id, "at first");
  // From one heading to the next, with the search.
  for (const [words, name, to] of [
    ["add the registry", /Add the registry/, "add-the-registry"],
    ["add a component", /Add a component/, "add-a-component"],
  ] as const) {
    await page.keyboard.press("ControlOrMeta+k");
    await page.getByPlaceholder("Search the docs").fill(words);
    await page.getByRole("option", { name }).first().waitFor();
    await page.keyboard.press("Enter");
    await page.waitForURL(`**/docs/installation?framework=effect#${to}`);
    await near(to, `after a search for ${words}`);
    expect(
      page.url().endsWith(`/docs/installation?framework=effect#${to}`),
      `search went to ${page.url()}`,
    );
  }
  // Another version is the same place, also with a heading in the address.
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(200);
  await page.getByRole("radio", { name: "React" }).click();
  await page.locator("article[data-version=react]").waitFor();
  await page.waitForTimeout(400);
  const scrolled = await page.evaluate(() => scrollY);
  expect(scrolled === 0, `changing the tab scrolled to ${scrolled}`);
  expect(
    page.url() === `${base}/docs/installation#add-a-component`,
    `the tab went to ${page.url()}`,
  );
  await page.getByRole("radio", { name: "Effect" }).click();
  // Going back takes the version of that address.
  await page.getByRole("link", { name: "Theming" }).first().click();
  await page.waitForURL("**/docs/theming?framework=effect");
  await page.goBack();
  await page.waitForURL(
    "**/docs/installation?framework=effect#add-a-component",
  );
  await page.locator("article[data-version=effect]").waitFor();
  await page.close();
});

await step("effect: who stays on React does not download it", async () => {
  const page = await open();
  const scripts: Promise<[url: string, text: string]>[] = [];
  page.on("response", (response) => {
    if (response.url().endsWith(".js")) {
      scripts.push(response.text().then((text) => [response.url(), text]));
    }
  });
  const loaded = async () =>
    (await Promise.all(scripts))
      .filter(([, text]) => text.includes("~effect/"))
      .map(([url]) => url);
  for (const path of ["/", "/kits", ...kits, ...docs]) {
    // A live screen never comes to rest, but its scripts do.
    await page.goto(base + path, { waitUntil: "networkidle" });
  }
  expect((await loaded()).length === 0, `they get ${await loaded()}`);
  await page.getByRole("radio", { name: "Effect" }).click();
  await drawnByEffect(page);
  expect((await loaded()).length > 0, "this check does not see Effect");
  await page.close();
});

await step("effect: a version that does not load says so", async () => {
  const page = await open();
  await page.goto(`${base}/docs/components/metric-card`);
  await page.waitForTimeout(500);
  await page.route(`${base}/**/*.js`, (route) =>
    route.fulfill({ contentType: "text/javascript", body: "throw 1" }),
  );
  await page.getByRole("radio", { name: "Effect" }).click();
  await page.getByText("Could not load the Effect version").waitFor();
  await page.close();
});

// The kits

await step(
  "kits: the pictures come when they are near, and hold still",
  async () => {
    const page = await open({ reducedMotion: "reduce" });
    await page.goto(`${base}/kits`);
    const pictures = page.locator(".kit-picture");
    expect((await pictures.count()) === kits.length, "a kit has no picture");
    await page.waitForTimeout(500);
    const last = pictures.last().locator("[data-brick]");
    expect((await last.count()) === 0, "the last one loads before it is near");
    await pictures.last().scrollIntoViewIfNeeded();
    await last.first().waitFor();
    const first = pictures.first();
    await first.scrollIntoViewIfNeeded();
    await first.locator("[data-brick=traffic-chart]").waitFor();
    const before = await first.innerText();
    await page.waitForTimeout(3500);
    expect((await first.innerText()) === before, "it moves");
    // The keys of a picture do nothing, and all of it leads to the kit.
    await page.keyboard.press("/");
    await page.getByPlaceholder("Search the docs").waitFor();
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    const box = (await first.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + 80);
    await page.waitForURL("**/kits/requests");
    await page.close();
  },
);

await step("kits: the screen works, and shows what is on it", async () => {
  const page = await open();
  await page.goto(`${base}/kits/api`);
  await oneVersion(page);
  const names = page.getByRole("navigation", {
    name: "Components on this screen",
  });
  const shown = page.locator("[data-shown]");
  for (const link of await names.getByRole("link").all()) {
    await link.hover();
    expect(
      (await shown.count()) > 0,
      `${await link.innerText()} is not on the screen`,
    );
  }
  await page.mouse.move(5, 5);
  await shown.first().waitFor({ state: "detached" });
  await page.keyboard.press("ControlOrMeta+Enter");
  const answer = page.locator("[data-brick=response-viewer]");
  await answer.getByText("201", { exact: true }).waitFor();
  // The screen has a search of its own, and that one comes first.
  await page.keyboard.press("/");
  const focused = await page.evaluate(() =>
    document.activeElement?.getAttribute("aria-label"),
  );
  expect(focused === "Find an endpoint", `/ goes to ${focused}`);
  await page.getByText("npx shadcn@latest add @brick/api-kit").waitFor();
  await names.getByRole("link", { name: "Request form" }).click();
  await page.waitForURL("**/docs/components/request-form");
  await page.close();
});

await step(
  "kits: the log lines fit the request, in both versions",
  async () => {
    for (const framework of ["react", "effect"]) {
      const page = await open();
      await page.goto(`${base}/kits/requests?framework=${framework}`);
      if (framework === "effect") {
        await page.locator("[data-effect=here]").waitFor({ state: "attached" });
      }
      await oneVersion(page);
      const details = page.locator("[data-brick=request-details]");
      // The example moves to the time of the visitor, and its lines move with it.
      await details.getByText(/^\+1\.\d\ds$/).waitFor();
      await page.close();
    }
  },
);

/** The colours of a screenshot at some places, as the page reads them. */
const coloursAt = (page: Page, places: Array<readonly [number, number]>) =>
  page.screenshot().then((picture) =>
    page.evaluate(
      async ([file, all]) => {
        const image = await createImageBitmap(
          await (await fetch(`data:image/png;base64,${file}`)).blob(),
        );
        const context = new OffscreenCanvas(
          image.width,
          image.height,
        ).getContext("2d", { willReadFrequently: true })!;
        context.drawImage(image, 0, 0);
        return all.map(([x, y]) =>
          context.getImageData(x, y, 1, 1).data.slice(0, 3).join(),
        );
      },
      [picture.toString("base64"), places] as const,
    ),
  );

await step(
  "kits: a name marks its component, and fades the others",
  async () => {
    for (const scheme of ["light", "dark"] as const) {
      // All of a screen is in the window, so every edge can be seen.
      const page = await open(
        { viewport: { width: 1440, height: 3600 }, reducedMotion: "reduce" },
        scheme,
      );
      for (const path of kits) {
        await page.goto(base + path);
        await oneVersion(page);
        const names = page
          .getByRole("navigation", { name: "Components on this screen" })
          .getByRole("link");
        for (const name of await names.all()) {
          const where = `${path}, ${await name.innerText()} (${scheme})`;
          await name.hover();
          await page.locator("[data-shown]").first().waitFor();
          await page.waitForTimeout(100);
          const marks = await page
            .locator(".kit-stage [data-brick]")
            .evaluateAll((all) =>
              all.map((each) => {
                const layer = getComputedStyle(each, "::after");
                const box = each.getBoundingClientRect();
                return {
                  name: each.getAttribute("data-brick")!,
                  shown: each.hasAttribute("data-shown"),
                  /** It holds the one that is meant, or is inside of it. */
                  near:
                    each.querySelector("[data-shown]") !== null ||
                    each.parentElement!.closest("[data-shown]") !== null,
                  faded:
                    layer.opacity === "1" &&
                    layer.backgroundColor !== "rgba(0, 0, 0, 0)",
                  // The opacity of all that it is in.
                  strength: (() => {
                    let strength = 1;
                    for (
                      let at: Element | null = each;
                      at;
                      at = at.parentElement
                    ) {
                      strength *= Number(getComputedStyle(at).opacity);
                    }
                    return strength;
                  })(),
                  left: box.left,
                  top: box.top,
                  right: box.right,
                  bottom: box.bottom,
                };
              }),
            );
          for (const each of marks) {
            expect(
              each.strength === 1,
              `${where}: ${each.name} is see-through`,
            );
            expect(
              each.faded === !(each.shown || each.near),
              `${where}: ${each.name} is ${each.faded ? "" : "not "}faded`,
            );
            if (!each.shown) continue;
            const [x, y] = [
              Math.round((each.left + each.right) / 2),
              Math.round((each.top + each.bottom) / 2),
            ];
            const edges = await coloursAt(page, [
              [Math.round(each.left) + 1, y],
              [Math.round(each.right) - 2, y],
              [x, Math.round(each.top) + 1],
              [x, Math.round(each.bottom) - 2],
            ]);
            expect(
              edges.every((colour) => colour === "255,107,61"),
              `${where}: the border of ${each.name} is ${edges.join(" ")}`,
            );
          }
        }
        if (shots) {
          await page.screenshot({
            path: join(shots, `marked-${path.slice(6)}-${scheme}.png`),
          });
        }
      }
      await page.close();
    }
  },
);

await step("kits: in their order, and a wheel moves the page", async () => {
  const page = await open({ reducedMotion: "reduce" });
  await page.goto(`${base}/kits`);
  const titles = await page.locator(".kit > h2").allInnerTexts();
  expect(
    titles.join() === "Requests,Logs,API explorer,Uptime,Jobs",
    `the kits are ${titles.join()}`,
  );
  for (const framework of ["react", "effect"]) {
    await page.goto(`${base}/kits/logs?framework=${framework}`);
    if (framework === "effect") {
      await page.locator("[data-effect=here]").waitFor({ state: "attached" });
    }
    await oneVersion(page);
    const lines = page.locator("[data-brick=log-stream] [data-line]");
    await lines.nth(3).hover();
    const top = () => page.evaluate(() => scrollY);
    const before = await top();
    await page.mouse.wheel(0, 900);
    await page.waitForTimeout(400);
    expect(
      (await top()) === before + 900,
      `with the pointer on the lines, a wheel goes from ${before} to ${await top()} (${framework})`,
    );
    // The number of new lines is below what stays at the top of the page.
    const fresh = page.getByRole("button", { name: /new lines?$/ });
    await fresh.waitFor();
    const nav = (await page.locator(".kit-stage > nav").boundingBox())!;
    const box = (await fresh.boundingBox())!;
    expect(
      box.y >= nav.y + nav.height && box.y < nav.y + nav.height + 60,
      `the new lines are announced at ${box.y}px (${framework})`,
    );
    await fresh.click();
    await page.waitForTimeout(400);
    const first = (await lines.first().boundingBox())!.y;
    expect(
      first >= nav.y + nav.height - 1 && first < 900,
      `the newest line is at ${first}px (${framework})`,
    );
  }
  await page.close();
});

await step(
  "a page loads the examples that it shows, and no others",
  async () => {
    const page = await open();
    const scripts: Promise<string>[] = [];
    page.on("response", (response) => {
      if (response.url().endsWith(".js")) scripts.push(response.text());
    });
    const has = async (words: string) =>
      (await Promise.all(scripts)).some((text) => text.includes(words));
    await page.goto(`${base}/docs/components/kbd`, {
      waitUntil: "networkidle",
    });
    expect(!(await has("Payments does not answer")), "Kbd loads the incidents");
    expect(!(await has("payments took too long")), "Kbd loads the requests");
    await page.goto(`${base}/docs/components/incident-timeline`, {
      waitUntil: "networkidle",
    });
    expect(await has("Payments does not answer"), "this check sees nothing");
    await page.close();
  },
);

await step("kits: the same page for Effect", async () => {
  for (const scheme of ["light", "dark"] as const) {
    for (const width of [1440, 320]) {
      const page = await open(
        { viewport: { width, height: 900 }, reducedMotion: "reduce" },
        scheme,
      );
      for (const path of kits) {
        const where = `${path} (effect, ${scheme}, ${width})`;
        await page.goto(`${base}${path}?framework=effect`);
        await page.locator(".kit-stage [data-effect=here]").waitFor({
          state: "attached",
        });
        await oneVersion(page);
        await page.getByText(/add @brick-effect\/\w+-kit/).waitFor();
        const sideways = await page.evaluate(
          () =>
            document.documentElement.scrollWidth -
            document.documentElement.clientWidth,
        );
        expect(sideways <= 0, `${where} is ${sideways}px too wide`);
        for (const issue of await runAxe(page)) {
          problems.push(`${where} axe: ${issue}`);
        }
        if (shots) {
          const name = path.slice(1).replaceAll("/", "-");
          await page.screenshot({
            path: join(shots, `${name}-${width}-${scheme}-effect.png`),
            fullPage: true,
          });
        }
      }
      await page.close();
    }
  }
});

// Home

/** The home page with a clock that only moves when it is told to. */
async function openHome(options: Parameters<typeof open>[0] = {}) {
  const page = await open(options);
  await page.clock.install();
  await page.goto(base);
  const chart = page.locator("[data-brick=traffic-chart]");
  const log = page.locator("[data-brick=request-log]");
  await chart
    .getByText(/\d\d:\d\d:\d\d/)
    .first()
    .waitFor();
  await page.clock.runFor(1000);
  return {
    page,
    chart,
    log,
    rows: log.getByRole("option"),
    plot: chart.getByRole("slider").first().locator(".."),
    title: () => log.getByRole("heading").innerText(),
    /** The bars as drawn, by their heights. */
    bars: () =>
      chart
        .locator("i[style]")
        .evaluateAll((all) =>
          all.map((each) => (each as HTMLElement).style.height).join(),
        ),
    /** Drags over the bars, as shares of their width, and stays down. */
    async drag(from: number, to: number) {
      const box = (await chart
        .getByRole("slider")
        .first()
        .locator("..")
        .boundingBox())!;
      await page.mouse.move(box.x + box.width * from, box.y + 40);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * to, box.y + 60, { steps: 6 });
    },
  };
}

await step(
  "home: full before any script runs, and the same after",
  async () => {
    const still = await open({ javaScriptEnabled: false });
    await still.goto(base);
    const facts = async (page: typeof still) => ({
      bars: await page.locator("[data-brick=traffic-chart] i[style]").count(),
      rows: await page.getByRole("option").count(),
      height: await page
        .locator(".wall")
        .evaluate((each) => each.getBoundingClientRect().height),
    });
    const before = await facts(still);
    expect(before.bars > 48, `the first render has ${before.bars} bars`);
    expect(before.rows > 10, `the first render has ${before.rows} rows`);
    await still.close();
    const { page } = await openHome({ viewport: { width: 1280, height: 720 } });
    const after = await facts(page);
    expect(
      Math.abs(after.height - before.height) < 1,
      `the wall goes from ${before.height}px to ${after.height}px`,
    );
    await page.clock.runFor(120_000);
    const later = await facts(page);
    expect(
      Math.abs(later.height - after.height) < 1,
      `the wall grew from ${after.height}px to ${later.height}px`,
    );
    await page.close();
  },
);

await step(
  "home: a window holds the chart still for as long as it is chosen",
  async () => {
    const { page, chart, log, bars, drag, title } = await openHome();
    const readout = () => chart.getByText(/ to .*held/).innerText();
    await drag(0.62, 0.8);
    const drawn = await bars();
    await page.clock.runFor(180_000);
    expect((await bars()) === drawn, "the chart moved on while drawing");
    await page.mouse.up();
    await page.mouse.move(5, 5);
    const [before, says, count] = [
      await bars(),
      await readout(),
      await title(),
    ];
    for (let minutes = 0; minutes < 20; minutes += 5) {
      await page.clock.runFor(300_000);
    }
    expect((await bars()) === before, "the chart moved on with a window");
    expect((await readout()) === says, "the window moved on");
    expect((await title()) === count, `${count} became ${await title()}`);
    const inside = await chart.evaluate((each) => {
      const window = each.querySelector(".border-primary")!;
      const [a, b] = [window, window.parentElement!].map((box) =>
        box.getBoundingClientRect(),
      );
      return a!.left >= b!.left && a!.right <= b!.right;
    });
    expect(inside, "the window left the chart");
    await chart.getByRole("button", { name: "Back to live" }).click();
    await page.mouse.move(5, 5);
    await chart.getByText("now", { exact: true }).waitFor();
    expect((await bars()) !== before, "back to live did not move on");
    expect(/^Request log (\d+) of \1$/.test(await title()), await title());
    await log.getByRole("option").first().waitFor();
    await page.close();
  },
);

await step("home: the edges of a window move with the keys", async () => {
  const { page, chart } = await openHome();
  const start = chart.getByRole("slider", { name: "Start of the window" });
  await start.focus();
  for (let index = 0; index < 5; index++) await page.keyboard.press("PageUp");
  expect((await start.getAttribute("aria-valuenow")) === "30", "not at 30");
  await chart.getByText("in this window").waitFor();
  await page.keyboard.press("Escape");
  await chart.getByText("in 12 minutes").waitFor();
  await page.close();
});

await step(
  "home: a filter changes every panel, and can be cleared",
  async () => {
    const { page, log, rows, title } = await openHome();
    const filters = page.locator("[data-brick=filter-panel]");
    const heat = () =>
      page.locator("[data-shape=hero]").getAttribute("data-heat");
    const calm = Number(await heat());
    await filters.getByRole("checkbox", { name: /Server error/ }).click();
    const failed = (await rows.allInnerTexts()).every((row) =>
      /\n500\n/.test(row),
    );
    expect(failed, "a request that did not fail is in the list");
    await page
      .locator("[data-brick=metric-card]")
      .first()
      .getByText("100.0%", { exact: true })
      .waitFor();
    await page.clock.runFor(4000);
    expect(Number(await heat()) > calm, "the field did not get rougher");
    await filters.getByRole("searchbox").fill("nothing like this");
    await log.getByText("No requests match").waitFor();
    await log.getByRole("button", { name: /Clear/ }).first().click();
    expect(/^Request log (\d+) of \1$/.test(await title()), await title());
    await page.close();
  },
);

await step("home: a row opens in the trace and the details", async () => {
  const { page, rows } = await openHome();
  const row = rows.nth(4);
  const route = (await row.innerText()).split("\n")[3]!;
  await row.click();
  await page
    .locator("[data-brick=trace-waterfall] h2")
    .getByText(route)
    .waitFor();
  expect((await row.getAttribute("aria-selected")) === "true", "not selected");
  await page.close();
});

await step("home: pause stops all of it, and play goes on", async () => {
  const { page, title, bars } = await openHome();
  await page.getByRole("button", { name: "Pause the traffic" }).click();
  await page.mouse.move(5, 5);
  const before = [await title(), await bars()].join();
  await page.clock.runFor(60_000);
  expect([await title(), await bars()].join() === before, "it went on");
  await page.getByRole("button", { name: "Play the traffic" }).click();
  await page.clock.runFor(2000);
  expect([await title(), await bars()].join() !== before, "it did not go on");
  await page.close();
});

await step("home: starts paused under reduced motion", async () => {
  const { page, bars } = await openHome({ reducedMotion: "reduce" });
  await page.getByRole("button", { name: "Play the traffic" }).waitFor();
  const before = await bars();
  await page.clock.runFor(60_000);
  expect((await bars()) === before, "it moves");
  await page.close();
});

await step("home: a finger chooses a window, and still scrolls", async () => {
  const { page, chart, plot } = await openHome({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  await plot.evaluate((each) => each.scrollIntoView({ block: "center" }));
  const box = (await plot.boundingBox())!;
  const touch = await page.context().newCDPSession(page);
  const swipe = async (dx: number, dy: number) => {
    const at = { x: box.x + box.width * 0.4, y: box.y + box.height * 0.6 };
    const send = (
      type: "touchStart" | "touchMove" | "touchEnd",
      share: number,
    ) =>
      touch.send("Input.dispatchTouchEvent", {
        type,
        touchPoints:
          type === "touchEnd"
            ? []
            : [{ x: at.x + dx * share, y: at.y + dy * share }],
      });
    await send("touchStart", 0);
    for (let index = 1; index <= 8; index++) await send("touchMove", index / 8);
    await send("touchEnd", 1);
  };
  const top = () => page.evaluate(() => scrollY);
  const before = await top();
  await swipe(120, 6);
  await chart.getByText("in this window").waitFor();
  expect((await top()) === before, "choosing a window scrolled the page");
  await chart.getByRole("button", { name: "Back to live" }).click();
  await swipe(4, -160);
  await page.waitForTimeout(300);
  expect((await top()) > before + 60, "the page does not scroll on the chart");
  await chart.getByText("in 12 minutes").waitFor();
  await page.close();
});

await step("home: the page scrolls over the log", async () => {
  const { page } = await openHome();
  const list = page.getByRole("listbox", { name: "Requests" });
  await list.hover();
  const before = await page.evaluate(() => scrollY);
  await page.mouse.wheel(0, 300);
  await page.waitForFunction((from) => scrollY >= from + 300, before);
  expect(
    (await list.evaluate((each) => each.scrollTop)) === 0,
    "the log scrolls by itself",
  );
  await page.close();
});

const boxOf = (page: Awaited<ReturnType<typeof open>>, name: string) =>
  page.locator(`[data-box=${name}]`);

await step("home: the boxes fill up, and nothing moves for it", async () => {
  for (const width of [320, 390, 1440]) {
    const page = await open({ viewport: { width, height: 844 } });
    // A Mac draws its key as a symbol, and the contrast is only for text.
    await page.addInitScript(() =>
      Object.defineProperty(navigator, "platform", { value: "Linux x86_64" }),
    );
    await page.goto(base);
    const boxes = page.locator("[data-box]");
    const heights = () =>
      boxes.evaluateAll((all) =>
        all.map((each) => Math.round(each.getBoundingClientRect().height)),
      );
    const empty = await heights();
    for (const each of await boxes.all()) {
      await each.scrollIntoViewIfNeeded();
      await each.locator("[data-brick], .files").first().waitFor();
    }
    const full = await heights();
    full.forEach((height, index) =>
      expect(
        Math.abs(height - empty[index]!) <= 8,
        `box ${index} grows from ${empty[index]} to ${height}px at ${width}px`,
      ),
    );
    const wide = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(wide <= 0, `the home page is ${wide}px too wide at ${width}px`);
    problems.push(
      ...(await runAxe(page)).map((each) => `home, ${width}: ${each}`),
    );
    await page.close();
  }
});

await step(
  "home: a lost connection leaves no gap and no line twice",
  async () => {
    const page = await open();
    await page.goto(base);
    const box = boxOf(page, "network");
    await box.scrollIntoViewIfNeeded();
    await box.getByRole("button", { name: "Drop the connection" }).click();
    await box.getByText("Not up to date: the connection is gone.").waitFor();
    const numbers = async () =>
      (await box.locator("dd").allInnerTexts()).map(Number);
    await page.waitForFunction(() => {
      const [sent, , shown] = [
        ...document.querySelectorAll("[data-box=network] dd"),
      ].map((each) => Number(each.textContent));
      return sent! > shown! + 2;
    });
    await box.getByRole("button", { name: "Connect again" }).click();
    await box.getByText("Not up to date").waitFor({ state: "detached" });
    const [sent, twice, shown] = await numbers();
    expect(sent === shown && twice === 3, `${sent}, ${twice} and ${shown}`);
    await page.close();
  },
);

await step("home: a component takes the colour and the corners", async () => {
  const page = await open();
  await page.goto(base);
  await boxOf(page, "theme").scrollIntoViewIfNeeded();
  const send = boxOf(page, "theme").getByRole("button", { name: /Send/ });
  const look = () =>
    send.evaluate((each) => {
      const { backgroundColor, borderRadius } = getComputedStyle(each);
      return `${backgroundColor} ${borderRadius}`;
    });
  const before = await look();
  await page.getByRole("radio", { name: "Violet" }).check({ force: true });
  await page.getByRole("radio", { name: "Square" }).click();
  await page.waitForTimeout(400);
  const after = await look();
  expect(after === "rgb(124, 58, 237) 0px", `${before} became ${after}`);
  await page.close();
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
