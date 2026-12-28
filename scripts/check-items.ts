/*
 * Runs every state of every item, and the worst data, in a real browser, in
 * React and in Effect:
 *
 *   bun scripts/check-items.ts [--no-build] [--shots=<dir>] [--only=light|dark|scenarios] [--name=<part of the name of an item or a scenario>]
 *
 * Each state has to say what its example says it does, pass axe, log nothing,
 * and fit a window 320 px wide. Then it does what people do, from
 * scripts/scenarios.ts. Both versions have to be the same picture.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { runAxe } from "./axe";
import { chromium, type Page } from "playwright";
import type { ItemState } from "../examples/define";
import { WORST } from "../examples/worst";
import { CATALOG, FRAMEWORKS } from "./catalog";
import { exampleOf, hasExample } from "./docs/samples";
import { pictureDifference } from "./pictures";
import { ROOT } from "./registry";
import { SCENARIOS } from "./scenarios";
import { API_SCENARIOS } from "./scenarios-api";
import { JOB_SCENARIOS } from "./scenarios-jobs";
import { LOG_SCENARIOS } from "./scenarios-logs";
import { UPTIME_SCENARIOS } from "./scenarios-uptime";
import { serveStatic } from "./static-server";

const flags = process.argv.slice(2);
const shots = flags.find((flag) => flag.startsWith("--shots="))?.slice(8);
if (shots) mkdirSync(shots, { recursive: true });

const dist = join(ROOT, "dist/test");
if (!flags.includes("--no-build") || !existsSync(dist)) {
  const built = spawnSync(
    "bunx",
    ["vite", "build", "-c", "test/browser/vite.config.ts"],
    {
      cwd: ROOT,
      stdio: "inherit",
      // React and Effect say more about a mistake then.
      env: { ...process.env, NODE_ENV: "development" },
    },
  );
  if (built.status !== 0) process.exit(1);
}

const problems: string[] = [];
const server = serveStatic(dist);
const browser = await chromium.launch();
const address = (query: Record<string, string>) =>
  `${server.url}?${new URLSearchParams(query)}`;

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
    async (item) =>
      [
        item.name,
        (await exampleOf(item.name)).states,
        // The Effect version once more, taken over from a server's HTML.
        item.effect ? [...FRAMEWORKS, "served"] : ["react"],
      ] as const,
  ),
);
let checked = 0;
// After one build the parts can run beside each other, each with `--no-build` and its own `--only`.
const only = flags.find((flag) => flag.startsWith("--only="))?.slice(7);
if (only && !["light", "dark", "scenarios"].includes(only)) {
  console.error(`There is no --only=${only}.`);
  process.exit(1);
}
const named = flags.find((flag) => flag.startsWith("--name="))?.slice(7) ?? "";
for (const scheme of ["light", "dark"] as const) {
  if (only && only !== scheme) continue;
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
  /** Keeps a picture of the page, and says when it is not the one of `twin`. */
  const shoot = async (name: string, framework: string, twin?: Buffer) => {
    // A text cursor that blinks is not a difference.
    const picture = await page.screenshot({ caret: "hide" });
    if (shots) {
      const file = `${name}-${scheme}-${framework}.png`;
      await Bun.write(join(shots, file), picture);
    }
    if (twin) {
      const difference = await pictureDifference(page, twin, picture);
      if (difference) problems.push(`${where} differs ${difference}`);
    }
    return picture;
  };
  const fits = async () => {
    const { sideways } = await read(page);
    if (sideways > 0) problems.push(`${where} is ${sideways}px too wide`);
  };

  for (const [item, states, frameworks] of examples) {
    if (!item.includes(named)) continue;
    for (const state of states) {
      let twins: Buffer[] = [];
      for (const framework of frameworks) {
        where = `${item} ${state.id} (${framework}, ${scheme})`;
        await page.goto(address({ item, state: state.id, framework, ...dark }));
        await page.waitForSelector("#root > *");
        await expectState(page, where, state);
        if (item === "traffic-chart" && state.id === "live") {
          const tallest = await page
            .locator("[data-brick] i[style]")
            .evaluateAll((all) =>
              Math.max(
                ...all.map((each) => each.getBoundingClientRect().height),
              ),
            );
          if (tallest < 100) {
            problems.push(`${where}: no bar over ${tallest}px`);
          }
        }
        for (const issue of await runAxe(page)) {
          problems.push(`${where} axe: ${issue}`);
        }
        const name = `${item}-${state.id}`;
        const wide = await shoot(`${name}-1200`, framework, twins[0]);
        await page.setViewportSize({ width: 320, height: 900 });
        await fits();
        const narrow = await shoot(`${name}-320`, framework, twins[1]);
        await page.setViewportSize({ width: 1200, height: 900 });
        twins = [wide, narrow];
        checked++;
      }
    }
  }

  for (const [item, all] of Object.entries(WORST)) {
    if (!item.includes(named)) continue;
    const frameworks = examples.find(([name]) => name === item)![2];
    for (const name of Object.keys(all)) {
      for (const width of [320, 1200]) {
        let twin: Buffer | undefined;
        for (const framework of frameworks) {
          where = `${item} worst "${name}" at ${width} (${framework}, ${scheme})`;
          await page.setViewportSize({ width, height: 900 });
          await page.goto(address({ item, worst: name, framework, ...dark }));
          await page.waitForSelector("#root > *");
          await fits();
          twin = await shoot(
            `${item}-worst-${name.replaceAll(" ", "-")}-${width}`,
            framework,
            twin,
          );
          checked++;
        }
      }
    }
  }
  await page.close();
}

const scenarios = [
  ...SCENARIOS,
  ...API_SCENARIOS,
  ...LOG_SCENARIOS,
  ...UPTIME_SCENARIOS,
  ...JOB_SCENARIOS,
].filter(({ name }) => (!only || only === "scenarios") && name.includes(named));
for (const scenario of scenarios) {
  const { name, at, phone = false, clock = false, run } = scenario;
  let twin: { picture: Buffer; text: string } | undefined;
  for (const framework of FRAMEWORKS) {
    const where = `"${name}" (${framework})`;
    const page = await browser.newPage({
      reducedMotion: "reduce",
      ...(phone
        ? {
            viewport: { width: 390, height: 844 },
            hasTouch: true,
            isMobile: true,
          }
        : { viewport: { width: 1280, height: 1500 } }),
    });
    // GitHub draws in software, where one change of the whole screen takes seconds.
    page.setDefaultTimeout(20_000);
    // What the page was given last, to say when a scenario fails.
    await page.addInitScript(() => {
      const last: string[] = [];
      Object.assign(window, { last });
      for (const type of [
        "touchstart",
        "touchend",
        "pointerdown",
        "pointerup",
        "pointercancel",
        "contextmenu",
        "click",
        "scroll",
      ]) {
        document.addEventListener(
          type,
          ({ target, timeStamp }) => {
            const words = target instanceof Element ? target.textContent : "";
            last.push(
              `${type} ${Math.round(timeStamp)} ${words?.slice(0, 16)}`,
            );
            last.splice(0, last.length - 16);
          },
          { capture: true, passive: true },
        );
      }
    });
    page.on("console", (message) => {
      if (message.type() === "error" || message.type() === "warning") {
        problems.push(`${where} logged: ${message.text().slice(0, 300)}`);
      }
    });
    page.on("pageerror", (error) =>
      problems.push(`${where} threw: ${error.message}`),
    );
    if (clock) await page.clock.install({ time: 1_766_447_990_000 });
    await page.goto(address({ ...at, framework, dark: "" }));
    await page.waitForSelector("#root > *");
    if (clock) await page.clock.runFor(1000);
    try {
      await run({
        page,
        expect: (ok, message) => {
          if (!ok) problems.push(`${where}: ${message}`);
        },
      });
      for (const issue of await runAxe(page)) {
        problems.push(`${where} axe: ${issue}`);
      }
      // Chromium on Linux can leave the edge of a letter behind that is gone.
      const opacity = (value: string) =>
        page.evaluate((next) => {
          document.documentElement.style.opacity = next;
        }, value);
      await opacity("0");
      await page.waitForTimeout(50);
      await opacity("");
      const now = {
        picture: await page.screenshot({ caret: "hide" }),
        text: await page.locator("#root").innerText(),
      };
      if (shots) {
        const file = `scenario-${name.replaceAll(/\W+/g, "-")}-${framework}.png`;
        await Bun.write(join(shots, file), now.picture);
      }
      if (twin) {
        if (twin.text !== now.text)
          problems.push(`${where} ends in other words`);
        const difference = await pictureDifference(
          page,
          twin.picture,
          now.picture,
        );
        if (difference) problems.push(`${where} differs ${difference}`);
      }
      twin = now;
    } catch (error) {
      const lines = (error as Error).message.split("\n");
      const what = lines.find((line) => line.includes("waiting for")) ?? "";
      const last = await page
        .evaluate("window.last.join(', ')")
        .catch(() => "the page went away");
      problems.push(`${where}: ${lines[0]} ${what.trim()}\n  after ${last}`);
    }
    await page.close();
  }
}

await browser.close();
await server.stop(true);
console.log(
  `${checked} states and ${scenarios.length} scenarios checked in a browser, in React and Effect`,
);
if (problems.length > 0) {
  console.error(`${problems.length} problems\n${problems.join("\n")}`);
  process.exit(1);
}
