/*
 * Times the large cases of examples/worst.ts in Chromium, in React and Effect.
 *
 *   bun scripts/measure.ts [--build]
 *
 * "update" is one new version of the props until the page has its new layout:
 * script, style and layout, not paint. "tick" is the same props with a later
 * time, as a running request gets them twice a second. "scroll" is the time between frames
 * while the page scrolls 100 px per frame; 16.7 ms is a full 60 per second.
 */
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { chromium } from "playwright";
import { FRAMEWORKS } from "./catalog";
import { catalogOf, ROOT } from "./registry";
import { serveStatic } from "./static-server";

if (process.argv.includes("--build")) {
  const built = spawnSync(
    "bunx",
    ["vite", "build", "-c", "test/browser/vite.config.ts"],
    {
      cwd: ROOT,
      stdio: "inherit",
    },
  );
  // The numbers would be those of the last build that worked.
  if (built.status !== 0) process.exit(1);
}
const server = serveStatic(join(ROOT, "dist/test"));
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });

const CASES = [
  ["traffic-chart", "300 buckets"],
  ["request-log", "10000 requests"],
  ["log-volume", "300 buckets"],
  ["log-stream", "10000 lines"],
  ["service-list", "200 services"],
  ["trace-waterfall", "2000 spans"],
  ["trace-waterfall", "10000 levels"],
  ["request-details", "2000 log lines"],
  ["run-timeline", "200 steps"],
  ["agent-run-screen", "200 steps"],
  ["eval-table", "1000 cases"],
  ["mcp-inspector", "50 tools"],
  ["tool-call", "5 MB output"],
] as const;

const both = new Set(catalogOf("effect").map(({ name }) => name));
const runs = CASES.flatMap(([item, worst]) =>
  FRAMEWORKS.filter((each) => each === "react" || both.has(item)).map(
    (framework) => ({ item, worst, framework }),
  ),
);
for (const { item, worst, framework } of runs) {
  const query = new URLSearchParams({ item, worst, framework });
  await page.goto(`${server.url}?${query}`);
  await page.waitForSelector("#root > *");
  await page.waitForTimeout(500);
  const result = await page.evaluate(async () => {
    const quantile = (list: number[], share: number) =>
      list.toSorted((a, b) => a - b)[Math.floor((list.length - 1) * share)]!;
    const frame = () => new Promise<number>(requestAnimationFrame);
    const props = window.initialProps as { now?: number };

    // Lists with something new in them each time, as a live screen gets them.
    const fresh = (turn: number) =>
      Object.fromEntries(
        Object.entries(window.initialProps as object).map(([key, value]) => {
          if (!Array.isArray(value) || !value[0]) return [key, value];
          const [first, ...rest] = value as object[];
          const more = "id" in first! ? { id: `new-${turn}` } : {};
          return [key, [{ ...first, ...more }, ...rest]];
        }),
      );

    const updates: number[] = [];
    for (let index = 0; index < 40; index++) {
      const from = performance.now();
      window.redraw({ ...fresh(index), now: (props.now ?? 0) + index * 500 });
      // Effect draws in a microtask.
      await Promise.resolve();
      void document.body.offsetHeight;
      updates.push(performance.now() - from);
      await frame();
    }

    const ticks: number[] = [];
    for (let index = 0; index < 40; index++) {
      const from = performance.now();
      const now = (props.now ?? 0) + 20_000 + index * 500;
      window.redraw({ ...(window.initialProps as object), now });
      await Promise.resolve();
      void document.body.offsetHeight;
      ticks.push(performance.now() - from);
      await frame();
    }

    const scrollers = [
      document.documentElement,
      ...document.querySelectorAll("*"),
    ].filter(
      (each) =>
        each.scrollHeight > each.clientHeight + 200 &&
        (each === document.documentElement ||
          /auto|scroll/.test(getComputedStyle(each).overflowY)),
    );
    const scroller = scrollers.sort(
      (a, b) => b.scrollHeight - a.scrollHeight,
    )[0];
    const frames: number[] = [];
    let last = await frame();
    for (let index = 0; scroller && index < 90; index++) {
      scroller.scrollTop += 100;
      const now = await frame();
      frames.push(now - last);
      last = now;
    }
    return {
      elements: document.querySelectorAll("#root *").length,
      updateMedian: quantile(updates, 0.5),
      updateWorst: quantile(updates, 1),
      tickMedian: quantile(ticks, 0.5),
      tickWorst: quantile(ticks, 1),
      frameMedian: frames.length ? quantile(frames, 0.5) : null,
      frame95: frames.length ? quantile(frames, 0.95) : null,
    };
  });
  const ms = (value: number | null) =>
    value === null ? "none" : `${value.toFixed(1)} ms`;
  console.log(
    `${item} (${framework}), ${worst}: ${result.elements} elements, update ${ms(result.updateMedian)} (worst ${ms(result.updateWorst)}), tick ${ms(result.tickMedian)} (worst ${ms(result.tickWorst)}), scroll frame ${ms(result.frameMedian)} (95th ${ms(result.frame95)})`,
  );
}
await browser.close();
await server.stop(true);
