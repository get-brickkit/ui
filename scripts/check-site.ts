/*
 * Checks the built site the way a visitor meets it, on a plain static server:
 *
 *   bun run build && bun scripts/check-site.ts [--shots=<dir>]
 *
 * Every page: status, title, description, canonical, axe, console, width.
 * Home: the incident, and the section that each part of it is about.
 * Docs: search, menu, copy, redirects. Resilience: every way to break the demo.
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

// Home

const panel = (page: Page, name: string) =>
  page.locator(`[data-panel=${name}]`);
const ship = (page: Page) =>
  page.getByRole("button", { name: "Ship a bad deploy" });
/** Where every panel is, so a check can say that none of them moved. */
const places = (page: Page) =>
  page.locator("[data-panel]").evaluateAll((all) =>
    all
      .map((each) => {
        const { width, height } = each.getBoundingClientRect();
        return `${each.getAttribute("data-panel")} ${Math.round(width)}x${Math.round(height)}`;
      })
      .join(", "),
  );
const lastLine = (page: Page) =>
  panel(page, "logs").locator("li").last().innerText();

async function failing(
  options?: Parameters<typeof open>[0],
  theme?: "light" | "dark",
) {
  const page = await open(options, theme);
  await page.goto(base);
  await ship(page).click();
  await panel(page, "approval")
    .getByText("Needs you")
    .waitFor({ timeout: 30_000 });
  return page;
}

await step("home: a full wall before any script, in the dark", async () => {
  const page = await browser.newPage({ javaScriptEnabled: false });
  await page.goto(base);
  const wall = await page.locator(".wall").innerText();
  for (const text of [
    "0.3",
    "Healthy",
    "all 5 healthy",
    "0 of 12",
    "2 failed",
  ]) {
    expect(wall.includes(text), `the first wall does not say "${text}"`);
  }
  expect(
    (await panel(page, "logs").locator("li").count()) === 9,
    "the first wall does not have nine log lines",
  );
  for (const name of [
    "Ready to install",
    "It already looks like your app",
    "It keeps working when the network does not",
    "The code is yours",
    "Or have your agent add it",
    "Questions",
  ]) {
    expect(
      await page.getByRole("heading", { name }).isVisible(),
      `"${name}" is not in the HTML`,
    );
  }
  expect(
    await page.evaluate(() =>
      document.documentElement.classList.contains("dark"),
    ),
    "the first visit is not dark",
  );
  await page.close();
});

await step("home: only the wall loads at first", async () => {
  const page = await open();
  const scripts: string[] = [];
  page.on("request", (request) => scripts.push(request.url()));
  await page.goto(base);
  await page.waitForTimeout(1500);
  const heavy = scripts.filter((url) =>
    /agent-run|eval-table|inspector/.test(url),
  );
  expect(heavy.length === 0, `the first load has ${heavy.join(", ")}`);
  const height = () => page.evaluate(() => document.body.scrollHeight);
  const before = await height();
  await page.locator("#agent").scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  await page.locator("#components").scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  expect(
    (await height()) === before,
    `loading the sections made the page ${(await height()) - before}px taller`,
  );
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

for (const theme of ["dark", "light"] as const) {
  await step(`home: ship and approve, in ${theme}`, async () => {
    const page = await open({}, theme);
    await page.goto(base);
    await page.waitForTimeout(500);
    const calm = await places(page);
    await page.close();

    const bad = await failing({}, theme);
    await panel(bad, "metrics").getByText("Failing").waitFor();
    await panel(bad, "deploy").getByText("12 of 12 on 4f2a91c").waitFor();
    // The colours of the panels fade in.
    await bad.waitForTimeout(700);
    for (const issue of await runAxe(bad)) {
      problems.push(`the failing wall (${theme}) axe: ${issue}`);
    }
    expect(
      (await places(bad)) === calm,
      `panels changed size: ${calm} to ${await places(bad)}`,
    );
    const approve = panel(bad, "approval").getByRole("button", {
      name: "Approve",
    });
    await approve.focus();
    await bad.keyboard.press("Enter");
    await panel(bad, "approval").getByText("You approved it.").waitFor();
    await panel(bad, "audit").getByText("approved the rollback").waitFor();
    expect(
      await approve.evaluate((each) => each === document.activeElement),
      "approving dropped the focus",
    );
    await panel(bad, "metrics")
      .getByText("Healthy")
      .waitFor({ timeout: 30_000 });
    await panel(bad, "services").getByText("all 5 healthy").waitFor();
    expect((await places(bad)) === calm, "recovering changed a panel's size");
    await bad.close();
  });
}

await step("home: deny, and it asks again", async () => {
  const page = await failing();
  await panel(page, "approval").getByRole("button", { name: "Deny" }).click();
  await panel(page, "approval").getByText("You denied it.").waitFor();
  await panel(page, "audit").getByText("denied the rollback").waitFor();
  await panel(page, "approval").getByText("Needs you").waitFor();
  await page.close();
});

await step("home: Dana approves when nobody does", async () => {
  const page = await failing();
  await panel(page, "approval")
    .getByText("Dana approved it.")
    .waitFor({ timeout: 40_000 });
  await page.close();
});

await step("home: pause, hold, filter, and rest off screen", async () => {
  const page = await open();
  await page.goto(base);
  const stands = async (why: string) => {
    const before = await lastLine(page);
    await page.waitForTimeout(1800);
    expect((await lastLine(page)) === before, `the logs moved ${why}`);
  };
  const moves = async (why: string) => {
    const before = await lastLine(page);
    await page.waitForTimeout(1800);
    expect((await lastLine(page)) !== before, `the logs stood still ${why}`);
  };
  await moves("at first");
  await page.getByRole("button", { name: "Pause" }).first().click();
  await stands("while paused");
  await page.getByRole("button", { name: "Play" }).first().click();
  await page.mouse.move(700, 10);
  await moves("after Play");
  await panel(page, "logs").locator("ol").hover();
  await panel(page, "logs").getByText("Held while you read").waitFor();
  await stands("under the pointer");
  await panel(page, "logs").getByRole("button", { name: "Errors" }).click();
  await panel(page, "logs").getByText("No errors in this window.").waitFor();
  await panel(page, "logs").getByRole("button", { name: "All" }).click();
  await page.locator("#questions").scrollIntoViewIfNeeded();
  await page.mouse.move(700, 10);
  await page.waitForTimeout(600);
  await stands("off screen");
  await page.close();
});

await step("home: still under reduced motion until asked", async () => {
  const page = await open({ reducedMotion: "reduce" });
  await page.goto(base);
  await page.getByRole("button", { name: "Play" }).first().waitFor();
  const before = await lastLine(page);
  await page.waitForTimeout(1500);
  expect((await lastLine(page)) === before, "the wall moves by itself");
  await ship(page).click();
  await panel(page, "deploy").getByText("Deploying").waitFor();
  await panel(page, "deploy").getByText("2 of 12").waitFor();
  await page.close();
});

await step("home: every section fits a phone, failing too", async () => {
  for (const width of [320, 390]) {
    const page = await failing({ viewport: { width, height: 844 } });
    for (const id of ["components", "theme", "network", "yours", "agent"]) {
      await page.locator(`#${id}`).scrollIntoViewIfNeeded();
      await page.waitForTimeout(300);
    }
    const wide = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    );
    expect(wide <= 0, `the home page is ${wide}px too wide at ${width}px`);
    await page.close();
  }
});

await step("home: the run goes on with what you decide", async () => {
  const page = await open();
  await page.goto(base);
  await page.locator("#components").scrollIntoViewIfNeeded();
  const run = page.locator("[data-brick=agent-run-screen]");
  await run.locator("[data-brick=approval-card], button").first().waitFor();
  await page.waitForTimeout(800);
  await run.getByRole("button", { name: "Approve", exact: true }).click();
  await page.locator("[data-run=finished]").waitFor({ timeout: 15_000 });
  await run.getByText("Approved by you.").waitFor();
  await page.getByRole("button", { name: "Run it again" }).click();
  await run.getByRole("button", { name: "Deny", exact: true }).click();
  await run.getByText("Denied by you.").waitFor({ timeout: 15_000 });
  await page.close();
});

await step("home: the theme controls change the item and the CSS", async () => {
  const page = await open();
  await page.goto(base);
  await page.locator("#theme").scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  const stage = page.locator(".stock");
  const approve = stage.getByRole("button", { name: "Approve" });
  const look = () =>
    approve.evaluate((each) => {
      const { backgroundColor, borderRadius } = getComputedStyle(each);
      return `${backgroundColor} ${borderRadius}`;
    });
  const css = page.getByLabel("The variables for index.css");
  await page.getByText("Violet", { exact: true }).click();
  await css.getByText("--primary: #6d28d9;").waitFor();
  await page.getByLabel("Corner radius").focus();
  await page.keyboard.press("Home");
  await css.getByText("--radius: 0rem;").waitFor();
  await page.waitForTimeout(300);
  expect(
    (await look()) === "rgb(109, 40, 217) 0px",
    `the button is ${await look()}`,
  );
  await page.getByRole("radio", { name: "Dark" }).click();
  await page.waitForTimeout(300);
  expect(
    (await look()) === "rgb(183, 155, 255) 0px",
    `in dark the button is ${await look()}`,
  );
  await approve.click();
  await stage.getByText("Approved by you.").waitFor();
  await stage.getByRole("button", { name: "Ask again" }).click();
  await approve.waitFor();
  await page.close();
});

await step("home: events lost, repeated and cut off", async () => {
  const page = await open();
  await page.goto(base);
  await page.locator("#network").scrollIntoViewIfNeeded();
  const section = page.locator("section:has(#network)");
  const strip = section.locator(".events");
  await section.getByText("argument").first().waitFor();
  await page.waitForTimeout(1200);
  const height = async () => (await section.boundingBox())!.height;
  const before = await height();
  await section.getByRole("button", { name: "Lose one" }).click();
  await section
    .getByText(/^Event \d+ is missing\. [\d, and]+ waits? for it\.$/)
    .waitFor();
  await strip.locator("[data-is=held]").first().waitFor();
  await strip.getByText("copy ignored").first().waitFor();
  await section
    .getByText("All 16 events are here")
    .waitFor({ timeout: 20_000 });
  expect((await height()) === before, "the section changed its height");
  // The next run.
  await strip.locator("[data-is=ahead]").first().waitFor();
  await section.getByRole("button", { name: "Send one twice" }).click();
  await section.getByText(/came twice\. The copy changed nothing\./).waitFor();
  await section.getByRole("button", { name: "Drop the connection" }).click();
  await section
    .getByText(/The connection is down\. The server is at/)
    .waitFor();
  await section
    .getByText("All 16 events are here")
    .waitFor({ timeout: 25_000 });
  await page.close();
});

await step("home: the file tree shows the source of a file", async () => {
  const page = await open();
  await page.goto(base);
  await page.locator("#yours").scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  const tree = page.getByRole("navigation", {
    name: "Files the command adds",
  });
  const file = tree.getByRole("button", { name: /^run-state\.ts/ });
  await file.click();
  await page
    .getByLabel("brick/core/run-state.ts")
    .getByText("reduceRun")
    .first()
    .waitFor();
  expect(
    (await file.getAttribute("aria-pressed")) === "true",
    "the chosen file is not marked",
  );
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
  await page.getByText("numbered events. Server-sent").waitFor();
  await page.close();
});

// The demo in the Resilience guide

const screen = (page: Page) => page.locator("[data-brick=agent-run-screen]");
const say = (page: Page, text: string | RegExp) =>
  page.getByText(text).first().waitFor({ timeout: 15_000 });
const press = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true }).click();

async function pendingDemo(options?: Parameters<typeof open>[0]) {
  const page = await open(options);
  await page.goto(`${base}/docs/resilience`);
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
await step("demo: approve, and the screen does not move", async () => {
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

await step("demo: a dropped connection", async () => {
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

await step("demo: events twice and out of order", async () => {
  const page = await pendingDemo();
  await page.getByText("Every event twice").click();
  await page.getByText("Out of order", { exact: true }).click();
  await press(page, "Approve");
  await say(page, /duplicates? ignored/);
  await say(page, /held back, waiting for \d+/);
  expect(
    JSON.stringify(await outcome(page)) === JSON.stringify(clean),
    "bad delivery changed how the run ends",
  );
  await page.close();
});

await step("demo: a refresh in the middle of a tool call", async () => {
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

await step("demo: a failed attempt is retried", async () => {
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

await step("demo: approved from another tab", async () => {
  const page = await pendingDemo();
  await press(page, "Approve from another tab");
  await say(page, /Dana approved this while you were looking\./);
  await press(page, "Put this record away");
  await page
    .locator("[data-brick=approval-record]")
    .waitFor({ state: "detached" });
  await page.close();
});

await step("demo: denied, on a phone, with one row of buttons", async () => {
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
