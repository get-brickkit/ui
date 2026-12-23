/*
 * Times the large cases of examples/worst.ts in Chromium.
 *
 *   bun scripts/measure.ts [--build]
 *
 * "update" is one new version of the props until the page has its new layout:
 * script, style and layout, not paint. "scroll" is the time between frames
 * while the page scrolls 100 px per frame; 16.7 ms is a full 60 per second.
 */
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { chromium } from "playwright";
import { ROOT } from "./registry";
import { serveStatic } from "./static-server";

if (process.argv.includes("--build")) {
  spawnSync("bunx", ["vite", "build", "-c", "test/browser/vite.config.ts"], {
    cwd: ROOT,
    stdio: "inherit",
  });
}
const server = serveStatic(join(ROOT, "dist/test"), 5293);
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 900 } });

const CASES = [
  ["traffic-chart", "300 buckets"],
  ["request-log", "10000 requests"],
  ["trace-waterfall", "2000 spans"],
  ["request-details", "2000 log lines"],
  ["run-timeline", "200 steps"],
  ["agent-run-screen", "200 steps"],
  ["eval-table", "1000 cases"],
  ["mcp-inspector", "50 tools"],
  ["tool-call", "5 MB output"],
] as const;

for (const [item, worst] of CASES) {
  const query = new URLSearchParams({ item, worst });
  await page.goto(`http://localhost:5293/?${query}`);
  await page.waitForSelector("#root > *");
  await page.waitForTimeout(500);
  const result = await page.evaluate(async () => {
    const quantile = (list: number[], share: number) =>
      list.toSorted((a, b) => a - b)[Math.floor((list.length - 1) * share)]!;
    const frame = () => new Promise<number>(requestAnimationFrame);
    const props = window.initialProps as { now?: number };

    // New lists each time, as a live screen gets them, so nothing is reused.
    const fresh = () =>
      Object.fromEntries(
        Object.entries(window.initialProps as object).map(([key, value]) => [
          key,
          Array.isArray(value) ? [...value] : value,
        ]),
      );

    const updates: number[] = [];
    for (let index = 0; index < 40; index++) {
      const from = performance.now();
      window.redraw({ ...fresh(), now: (props.now ?? 0) + index * 500 });
      void document.body.offsetHeight;
      updates.push(performance.now() - from);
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
      frameMedian: frames.length ? quantile(frames, 0.5) : null,
      frame95: frames.length ? quantile(frames, 0.95) : null,
    };
  });
  const ms = (value: number | null) =>
    value === null ? "none" : `${value.toFixed(1)} ms`;
  console.log(
    `${item}, ${worst}: ${result.elements} elements, update ${ms(result.updateMedian)} (worst ${ms(result.updateWorst)}), scroll frame ${ms(result.frameMedian)} (95th ${ms(result.frame95)})`,
  );
}
await browser.close();
await server.stop(true);
