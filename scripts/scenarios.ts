import type { Locator, Page } from "playwright";

/*
 * What people do with the items. `check-items.ts` runs every scenario on the
 * React version and on the Effect version, and compares how the page looks at
 * the end. A scenario finds things the way a person does, by role and name.
 */

export type Scenario = {
  name: string;
  /** The page: the whole screen of the Requests guide, or one item. */
  at: Record<string, string>;
  /** A phone with a touch screen. */
  phone?: boolean;
  /** A clock that moves only when it is told to. */
  clock?: boolean;
  run: (tools: Tools) => Promise<void>;
};

export type Tools = {
  page: Page;
  expect: (ok: boolean, message: string) => void;
};

const screen = { screen: "" };
export const item = (name: string, state: string) => ({ item: name, state });
export const worst = (name: string, data: string) => ({
  item: name,
  worst: data,
});

/** Waits until the page has drawn what it was told. */
export const settle = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => done())),
      ),
  );
/** Moves the whole screen on, to so many seconds after where it starts. */
const goTo = async (page: Page, seconds: number) => {
  await page.evaluate((to) => window.goTo(to), seconds);
  await settle(page);
};
/** Draws one item again with some of its props changed. */
export const redraw = async (page: Page, props: Record<string, unknown>) => {
  await page.evaluate(
    (changed) =>
      window.redraw({ ...(window.initialProps as object), ...changed }),
    props,
  );
  await settle(page);
};
export const away = (page: Page) => page.mouse.move(2, 2);

const parts = (page: Page) => {
  const chart = page.locator("[data-brick=traffic-chart]");
  const log = page.locator("[data-brick=request-log]");
  const list = page.getByRole("listbox", { name: "Requests" });
  const rows = log.getByRole("option");
  return {
    chart,
    start: chart.getByRole("slider", { name: "Start of the window" }),
    end: chart.getByRole("slider", { name: "End of the window" }),
    bars: () =>
      chart
        .locator("[aria-hidden] > i[style]")
        .evaluateAll((all) =>
          all.map((each) => (each as HTMLElement).style.height).join(),
        ),
    log,
    list,
    rows,
    top: () => rows.first().innerText(),
    title: () => log.getByRole("heading").innerText(),
    filters: page.locator("[data-brick=filter-panel]"),
    trace: page.locator("[data-brick=trace-waterfall]"),
    details: page.locator("[data-brick=request-details]"),
  };
};

/** The box of the bars, which holds the edges of the window. */
const plotOf = async (page: Page) =>
  (await parts(page).start.locator("..").boundingBox())!;
/** Presses on the bars and moves, as shares of their width, and stays down. */
const drag = async (page: Page, from: number, to: number) => {
  const box = await plotOf(page);
  await page.mouse.move(box.x + box.width * from, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * to, box.y + 60, { steps: 6 });
};
const swipe = async (page: Page, dx: number, dy: number) => {
  const box = await plotOf(page);
  const x = box.x + box.width * 0.4;
  await swipeFrom(page, x, box.y + box.height * 0.6, dy, dx);
};
/** Moves a finger from a place, and lets it go. */
export const swipeFrom = async (
  page: Page,
  x: number,
  y: number,
  dy: number,
  dx = 0,
) => {
  const touch = await page.context().newCDPSession(page);
  const send = (type: "touchStart" | "touchMove" | "touchEnd", share: number) =>
    touch.send("Input.dispatchTouchEvent", {
      type,
      touchPoints:
        type === "touchEnd" ? [] : [{ x: x + dx * share, y: y + dy * share }],
    });
  await send("touchStart", 0);
  for (let index = 1; index <= 8; index++) await send("touchMove", index / 8);
  await send("touchEnd", 1);
  await page.waitForTimeout(100);
};

const selectedId = (rows: Locator) =>
  rows.evaluateAll(
    (all) =>
      all.find((each) => each.getAttribute("aria-selected") === "true")
        ?.ariaPosInSet ?? null,
  );
const inView = (list: Locator) =>
  list.evaluate((box) => {
    const row = document.getElementById(
      box.getAttribute("aria-activedescendant")!,
    )!;
    const [a, b] = [row, box].map((each) => each.getBoundingClientRect());
    return a!.top >= b!.top - 1 && a!.bottom <= b!.bottom + 1;
  });

/** `data-dither="off"` leaves no texture, however the item looks. */
const solid = (at: Record<string, string>): Scenario => ({
  name: `no texture with data-dither="off", in ${Object.values(at).join(" ")}`,
  at,
  async run({ page, expect }) {
    const textures = () =>
      page.evaluate(
        () =>
          [...document.querySelectorAll("#root *")].filter((each) =>
            getComputedStyle(each).maskImage.includes("url("),
          ).length,
      );
    expect((await textures()) > 0, "there is no texture to begin with");
    await page.evaluate(() => {
      document.body.dataset.dither = "off";
    });
    await settle(page);
    const left = await textures();
    expect(left === 0, `${left} textures are left`);
  },
});

export const SCENARIOS: Scenario[] = [
  {
    name: "a window holds the chart still, while it is drawn and for 20 minutes after",
    at: screen,
    async run({ page, expect }) {
      const { chart, bars, title } = parts(page);
      await drag(page, 0.62, 0.8);
      const drawn = await bars();
      await goTo(page, 180);
      expect((await bars()) === drawn, "the chart moved on under the press");
      await page.mouse.up();
      await away(page);
      const before = await bars();
      const says = await chart.getByText(/ to .*held/).innerText();
      const count = await title();
      for (let minute = 4; minute <= 24; minute += 4) {
        await goTo(page, minute * 60);
        expect((await bars()) === before, `the chart moved on at ${minute}`);
      }
      expect(
        (await chart.getByText(/ to .*held/).innerText()) === says,
        "the window moved on",
      );
      // The rest of the title counts all requests, and there are more by now.
      const inside = (text: string) => text.split(" of ")[0];
      expect(
        inside(await title()) === inside(count),
        `${count} became ${await title()}`,
      );
      await chart.getByRole("button", { name: "Back to live" }).click();
      await away(page);
      await chart.getByText("now", { exact: true }).waitFor();
      expect((await bars()) !== before, "back to live did not move on");
    },
  },
  {
    name: "an edge of the window is dragged, also past the other one",
    at: screen,
    async run({ page, expect }) {
      const { start, end } = parts(page);
      await drag(page, 0.25, 0.5);
      await page.mouse.up();
      const values = async () =>
        [
          await start.getAttribute("aria-valuenow"),
          await end.getAttribute("aria-valuenow"),
        ].join();
      expect((await values()) === "12,24", `the window is ${await values()}`);
      const box = await plotOf(page);
      await page.mouse.move(box.x + box.width * 0.25, box.y + 20);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.375, box.y, { steps: 4 });
      expect((await values()) === "18,24", `the edge is at ${await values()}`);
      await page.mouse.move(box.x + box.width * 0.75, box.y, { steps: 4 });
      await page.mouse.up();
      expect((await values()) === "24,36", `past it is ${await values()}`);
      await away(page);
    },
  },
  {
    name: "a window is chosen, moved and cleared with the keys",
    at: screen,
    async run({ page, expect }) {
      const { chart, start, end } = parts(page);
      await page.keyboard.press("Tab");
      expect(
        await start.evaluate((each) => each === document.activeElement),
        "Tab does not go to the start of the window first",
      );
      for (let index = 0; index < 5; index++) {
        await page.keyboard.press("PageUp");
      }
      await page.keyboard.press("ArrowRight");
      expect((await start.getAttribute("aria-valuenow")) === "31", "not at 31");
      await page.keyboard.press("Tab");
      await page.keyboard.press("ArrowLeft");
      await page.keyboard.press("ArrowDown");
      expect((await end.getAttribute("aria-valuenow")) === "46", "not at 46");
      expect(
        /next to it \d+ succeeded/.test(
          (await end.getAttribute("aria-valuetext"))!,
        ),
        "an edge does not read out its bucket",
      );
      await chart.getByText("in this window").waitFor();
      await page.keyboard.press("Escape");
      await chart.getByText("in 12 minutes").waitFor();
    },
  },
  {
    name: "the pointer reads out a bucket, and stops when it leaves",
    at: screen,
    async run({ page }) {
      const { chart } = parts(page);
      const box = await plotOf(page);
      await page.mouse.move(box.x + box.width / 2, box.y + 30);
      await chart.getByText(/^\d+ succeeded, 0 client, \d+ server$/).waitFor();
      await away(page);
      await chart.getByText("Drag to zoom in").waitFor();
    },
  },
  {
    name: "a finger chooses a window, still scrolls the page, and taps a bucket",
    at: screen,
    phone: true,
    async run({ page, expect }) {
      const { chart, start } = parts(page);
      const top = () => page.evaluate(() => scrollY);
      await swipe(page, 120, 6);
      await chart.getByText("in this window").waitFor();
      expect((await top()) === 0, "choosing a window scrolled the page");
      // A tap right after a swipe only stops it, and nobody is that fast.
      await page.waitForTimeout(500);
      await chart.getByRole("button", { name: "Back to live" }).tap();
      // Until the window is gone, its edge is under the finger.
      await chart.getByText("in 12 minutes").waitFor();
      await swipe(page, 4, -160);
      // The page glides on for a moment.
      for (let last = -1; last !== (await top());) {
        last = await top();
        await page.waitForTimeout(150);
      }
      expect((await top()) > 60, "the page does not scroll on the chart");
      await chart.getByText("in 12 minutes").waitFor();
      await page.evaluate(() => scrollTo(0, 0));
      await settle(page);
      const plot = start.locator("..");
      const tap = () => plot.tap({ position: { x: 100, y: 60 } });
      await tap();
      await chart.getByText(/succeeded, 0 client/).waitFor();
      await tap();
      await chart.getByText("Drag to zoom in").waitFor();
    },
  },
  {
    name: "a press that the chart lost does not choose anything later",
    at: item("traffic-chart", "live"),
    async run({ page, expect }) {
      const { chart } = parts(page);
      await drag(page, 0.3, 0.31);
      await redraw(page, { loading: true });
      await page.mouse.up();
      await redraw(page, {});
      const box = await plotOf(page);
      await page.mouse.move(box.x + box.width * 0.8, box.y + 40, { steps: 4 });
      expect(
        (await chart.getByText("in this window").count()) === 0,
        "moving without a press chose a window",
      );
      await away(page);
    },
  },
  {
    name: "a readout goes with the bars when the chart loads under the pointer",
    at: item("traffic-chart", "live"),
    async run({ page }) {
      const { chart } = parts(page);
      const box = await plotOf(page);
      await page.mouse.move(box.x + box.width / 2, box.y + 30);
      await chart.getByText(/succeeded, /).waitFor();
      await redraw(page, { loading: true });
      await away(page);
      await redraw(page, {});
      await chart.getByText("Drag to zoom in").waitFor();
    },
  },
  {
    name: "a touch on an edge that is cancelled brings the window back",
    at: screen,
    phone: true,
    async run({ page, expect }) {
      const { chart, start, end } = parts(page);
      await swipe(page, 120, 6);
      await chart.getByText("in this window").waitFor();
      const values = async () =>
        [
          await start.getAttribute("aria-valuenow"),
          await end.getAttribute("aria-valuenow"),
        ].join();
      const before = await values();
      const box = (await end.boundingBox())!;
      const at = { x: box.x + box.width / 2, y: box.y + 20 };
      const touch = await page.context().newCDPSession(page);
      const send = (type: "touchStart" | "touchMove", x: number) =>
        touch.send("Input.dispatchTouchEvent", {
          type,
          touchPoints: [{ x, y: at.y }],
        });
      await send("touchStart", at.x);
      for (const by of [10, 30, 60]) await send("touchMove", at.x + by);
      await settle(page);
      expect((await values()) !== before, "the edge does not move");
      await touch.send("Input.dispatchTouchEvent", {
        type: "touchCancel",
        touchPoints: [],
      });
      await settle(page);
      expect((await values()) === before, `it stays at ${await values()}`);
    },
  },
  {
    name: "an edge leaves the keys of the browser alone, and gets the focus back",
    at: screen,
    async run({ page, expect }) {
      const { chart, start, end } = parts(page);
      await start.focus();
      await page.keyboard.press("PageUp");
      const at = await start.getAttribute("aria-valuenow");
      for (const key of ["Alt+ArrowRight", "Meta+ArrowRight"]) {
        await page.keyboard.press(key);
        await settle(page);
        const now = await start.getAttribute("aria-valuenow");
        expect(now === at, `${key} moves it to ${now}`);
      }
      await chart.getByRole("button", { name: "Back to live" }).focus();
      await page.keyboard.press("Enter");
      await settle(page);
      expect(
        await end.evaluate((each) => each === document.activeElement),
        "the focus is not on the end of the window",
      );
    },
  },
  {
    name: "a filter changes every panel, and can be cleared",
    at: screen,
    async run({ page, expect }) {
      const { filters, rows, log, title } = parts(page);
      const box = filters.getByRole("checkbox", { name: /Server error/ });
      await box.click();
      expect((await box.getAttribute("aria-checked")) === "true", "unchecked");
      expect(
        (await rows.allInnerTexts()).every((row) => /\n500\n/.test(row)),
        "a request that did not fail is in the list",
      );
      await page
        .locator("[data-brick=metric-card]")
        .getByText("100.0%", { exact: true })
        .waitFor();
      const search = filters.getByRole("searchbox");
      await search.pressSequentially("nothing like this");
      await log.getByText("No requests match these filters").waitFor();
      await log.getByRole("button", { name: "Clear filters" }).click();
      expect((await search.inputValue()) === "", "the search is still there");
      expect(
        await log
          .locator("h2")
          .evaluate((each) => each === document.activeElement),
        "the focus went away with the button",
      );
      expect(/^Request log ([\d,]+) of \1$/.test(await title()), await title());
    },
  },
  {
    name: "options are chosen with the keys, and by their words",
    at: item("filter-panel", "open"),
    async run({ page, expect }) {
      const { filters } = parts(page);
      const box = (name: RegExp) => filters.getByRole("checkbox", { name });
      await filters.getByRole("searchbox").focus();
      await page.keyboard.press("Tab");
      await page.keyboard.press("Space");
      const first = box(/Succeeded/);
      expect((await first.getAttribute("aria-checked")) === "true", "Space");
      await filters.getByText("catalog", { exact: true }).click();
      expect(
        (await box(/catalog/).getAttribute("aria-checked")) === "true",
        "a press on the words",
      );
      await page.keyboard.press("Tab");
      await filters.getByRole("button", { name: "Clear all" }).click();
      expect(
        (await first.getAttribute("aria-checked")) === "false",
        "Clear all",
      );
      expect(
        await filters
          .locator("h2")
          .evaluate((each) => each === document.activeElement),
        "the focus went away with the button",
      );
    },
  },
  {
    name: "a long group opens and closes",
    at: item("filter-panel", "many"),
    async run({ page, expect }) {
      const { filters } = parts(page);
      await filters.getByRole("button", { name: "Show 4 more" }).click();
      await filters.getByText("worker-12").click();
      await filters.getByRole("button", { name: "Show fewer" }).click();
      const names = await filters.getByRole("checkbox").count();
      expect(
        names === 9,
        `${names} options are left, and not 8 and the chosen`,
      );
    },
  },
  {
    name: "a live list holds still under the pointer, and counts what is new",
    at: screen,
    async run({ page, expect }) {
      const { rows, top, title } = parts(page);
      const first = await top();
      await goTo(page, 1);
      const second = await top();
      expect(second !== first, "a new request is not on top");
      await rows.nth(3).hover();
      await goTo(page, 30);
      expect((await top()) === second, "the list moved under the pointer");
      expect((await title()).endsWith("29 new"), await title());
      await away(page);
      await settle(page);
      expect((await top()) !== second, "the list does not go on");
      expect(!(await title()).includes("new"), "it still says what is new");
    },
  },
  {
    name: "a live list holds still while it is scrolled",
    at: screen,
    async run({ page, expect }) {
      const { list, rows, log } = parts(page);
      await list.evaluate((each) => (each.scrollTop = 3400));
      await settle(page);
      const place = () => rows.first().getAttribute("aria-posinset");
      const [before, says] = [await place(), await rows.nth(9).innerText()];
      expect(before === "93", `the first row in the page is ${before}`);
      await goTo(page, 60);
      expect((await rows.nth(9).innerText()) === says, "the rows moved");
      await log.getByRole("button", { name: "Show 60 new" }).click();
      await settle(page);
      expect((await place()) === "1", "it did not go to the top");
      expect(
        (await list.evaluate((each) => each.scrollTop)) === 0,
        "it is not scrolled to the top",
      );
    },
  },
  {
    name: "a held list shows other filters and another order at once",
    at: screen,
    async run({ page, expect }) {
      const { rows, filters, title, log } = parts(page);
      await filters.getByRole("checkbox", { name: /Server error/ }).focus();
      await rows.nth(3).hover();
      await goTo(page, 20);
      await page.keyboard.press("Space");
      await settle(page);
      expect(
        (await rows.allInnerTexts()).every((row) => /\n500\n/.test(row)),
        "the held list does not follow the filters",
      );
      expect(!(await title()).includes("new"), await title());
      await log.getByRole("radio", { name: "Slowest" }).click();
      const took = await rows.evaluateAll((all) =>
        all.map((each) =>
          parseInt((each as HTMLElement).innerText.split("\n").at(-1)!),
        ),
      );
      expect(
        took.every((each, index) => index === 0 || each <= took[index - 1]!),
        "the slowest are not first",
      );
    },
  },
  {
    name: "a list that was empty for a while starts again at its top",
    at: screen,
    async run({ page, expect }) {
      const { filters, log, list, rows, title } = parts(page);
      const search = filters.getByRole("searchbox");
      await search.focus();
      await rows.nth(3).hover();
      await list.evaluate((each) => (each.scrollTop = 3400));
      await settle(page);
      await page.keyboard.type("request 3008 failed");
      await log.getByText("No requests match these filters").waitFor();
      await away(page);
      // The one that matches comes eight seconds later.
      await goTo(page, 8);
      expect((await rows.count()) === 1, `${await rows.count()} rows`);
      expect(!(await title()).includes("new"), await title());
      await log.getByRole("button", { name: "Clear filters" }).click();
      await away(page);
      await goTo(page, 9);
      expect(!(await title()).includes("new"), `then ${await title()}`);
    },
  },
  {
    name: "a held row does not say Running once it has left the list",
    at: item("request-log", "live"),
    clock: true,
    async run({ page, expect }) {
      const { rows } = parts(page);
      await rows.nth(1).hover();
      const first = () => rows.first().innerText();
      expect((await first()).includes("Running"), await first());
      await page.evaluate(() => {
        const props = window.initialProps as { requests: object[] };
        window.redraw({ ...props, requests: props.requests.slice(1) });
      });
      await page.clock.runFor(1000);
      const says = await first();
      expect(/No longer in this list/.test(says), says);
      expect(!/Running|\d+s$/.test(says), `it goes on: ${says}`);
      expect((await rows.count()) === 6, "the rows moved");
    },
  },
  {
    name: "a list without a choice to make scrolls with the keys",
    at: worst("request-log", "10000 requests"),
    async run({ page, expect }) {
      const { rows, list } = parts(page);
      await redraw(page, { fixed: true });
      await list.focus();
      const top = () => list.evaluate((each) => each.scrollTop);
      await page.keyboard.press("PageDown");
      await page.waitForTimeout(300);
      expect((await top()) > 100, `Page Down scrolls to ${await top()}`);
      await page.keyboard.press("End");
      await page.waitForTimeout(300);
      expect((await top()) > 300_000, `End scrolls to ${await top()}`);
      expect((await selectedId(rows)) === null, "it chose a request");
      await page.keyboard.press("Home");
      await page.waitForTimeout(300);
    },
  },
  {
    name: "the focus goes to the list when the number of new requests goes",
    at: screen,
    async run({ page, expect }) {
      const { list, log, rows } = parts(page);
      await list.evaluate((each) => (each.scrollTop = 3400));
      await settle(page);
      await goTo(page, 5);
      await log.getByRole("button", { name: "Show 5 new" }).focus();
      await page.keyboard.press("Enter");
      await settle(page);
      expect(
        await list.evaluate((each) => each === document.activeElement),
        "the focus is not on the list",
      );
      expect((await rows.first().getAttribute("aria-posinset")) === "1", "top");
    },
  },
  {
    name: "a request that finishes does so in its place",
    at: item("request-log", "live"),
    async run({ page, expect }) {
      const { rows } = parts(page);
      await rows.nth(1).hover();
      await page.evaluate(() => {
        const props = window.initialProps as { requests: object[] };
        const [running, ...others] = props.requests;
        window.redraw({
          ...props,
          requests: [
            { ...others[0], id: "later", startedAt: 1_766_447_999_000 },
            { ...running, durationMs: 4200, status: 201 },
            ...others,
          ],
        });
      });
      await settle(page);
      const first = await rows.first().innerText();
      expect(/201/.test(first) && /4\.20s/.test(first), first);
      await page.getByRole("button", { name: "Show 1 new" }).waitFor();
    },
  },
  {
    name: "the keys go through ten thousand requests",
    at: worst("request-log", "10000 requests"),
    async run({ page, expect }) {
      const { rows, list } = parts(page);
      await page.keyboard.press("Tab");
      await page.keyboard.press("Tab");
      expect(
        await list.evaluate((each) => each === document.activeElement),
        "the list is not the second stop",
      );
      const go = async (key: string, to: string) => {
        await page.keyboard.press(key);
        await settle(page);
        const at = await selectedId(rows);
        expect(at === to, `${key} goes to ${at}, and not to ${to}`);
        expect(await inView(list), `after ${key} the row is out of view`);
        const count = await rows.count();
        expect(count < 60, `${count} rows are in the page`);
      };
      await go("Home", "1");
      await go("ArrowDown", "2");
      await go("ArrowUp", "1");
      await go("End", "10000");
      await go("ArrowDown", "10000");
      await go("PageUp", String(10_000 - 16));
      await go("Home", "1");
    },
  },
  {
    name: "a request opens in the trace and the details",
    at: screen,
    async run({ page, expect }) {
      const { rows, trace, details } = parts(page);
      const route = (await rows.nth(4).innerText()).split("\n")[3]!;
      await rows.nth(4).click();
      await details.getByText(route).waitFor();
      await trace.getByRole("treegrid").waitFor();
      expect((await selectedId(rows)) === "5", "the row is not selected");
      await away(page);
    },
  },
  {
    name: "the same request twice is one row, as it was the last time",
    at: item("request-log", "live"),
    async run({ page, expect }) {
      const { rows } = parts(page);
      await page.evaluate(() => {
        const props = window.initialProps as { requests: object[] };
        window.redraw({
          ...props,
          requests: [...props.requests, { ...props.requests[1], status: 418 }],
        });
      });
      await settle(page);
      expect((await rows.count()) === 6, `${await rows.count()} rows`);
      expect(/418/.test(await rows.nth(1).innerText()), "not the last version");
      await rows.first().click();
      for (const to of ["2", "3"]) {
        await page.keyboard.press("ArrowDown");
        await settle(page);
        expect((await selectedId(rows)) === to, `the keys stick before ${to}`);
      }
      await away(page);
    },
  },
  {
    name: "the same log line twice does not break the details",
    at: item("request-details", "failed"),
    async run({ page, expect }) {
      const { details } = parts(page);
      const lines = details.getByRole("listitem");
      const count = await lines.count();
      await page.evaluate(() => {
        const props = window.initialProps as { logs: object[] };
        window.redraw({ ...props, logs: [...props.logs, props.logs[0]] });
      });
      await settle(page);
      expect((await lines.count()) === count + 1, "a line is missing");
    },
  },
  {
    name: "a span opens and closes with a press, and its spans fold",
    at: item("trace-waterfall", "failed"),
    async run({ page, expect }) {
      const { trace } = parts(page);
      const rows = trace.locator('[data-slot="waterfall-row"]');
      const hide = trace.getByRole("button", { name: "Hide" });
      const all = await rows.count();
      await rows.nth(1).click();
      await hide.waitFor();
      expect(
        (await rows.nth(1).getAttribute("aria-selected")) === "true",
        "not selected",
      );
      await rows.nth(1).click();
      expect((await hide.count()) === 0, "the second press did not close it");
      await rows.nth(0).locator('[data-slot="waterfall-indicator"]').click();
      await settle(page);
      expect((await rows.count()) === 1, `${await rows.count()} rows are left`);
      expect((await hide.count()) === 0, "folding opened the details");
      await rows.nth(0).locator('[data-slot="waterfall-indicator"]').click();
      await settle(page);
      expect((await rows.count()) === all, "the spans did not come back");
      await rows.nth(2).click();
      await hide.click();
      expect((await hide.count()) === 0, "Hide did not close it");
      await away(page);
    },
  },
  {
    name: "a long attribute starts folded in every span",
    at: item("trace-waterfall", "failed"),
    async run({ page, expect }) {
      const { trace } = parts(page);
      const rows = trace.locator('[data-slot="waterfall-row"]');
      const more = trace.getByRole("button", { name: "Show more" });
      await page.evaluate(() => {
        const props = window.initialProps as { spans: object[] };
        const attributes = { query: "select 1; ".repeat(2500) };
        window.redraw({
          ...props,
          spans: props.spans.map((span) => ({ ...span, attributes })),
        });
      });
      await settle(page);
      await rows.nth(1).click();
      await more.click();
      expect((await more.count()) === 0, "Show more does not show it");
      await rows.nth(2).click();
      expect((await more.count()) === 1, "the next span starts unfolded");
      await away(page);
    },
  },
  {
    name: "the keys walk through a trace",
    at: item("trace-waterfall", "failed"),
    async run({ page, expect }) {
      const { trace } = parts(page);
      const rows = trace.locator('[data-slot="waterfall-row"]');
      const hide = trace.getByRole("button", { name: "Hide" });
      const focused = () =>
        rows.evaluateAll((all) =>
          all.findIndex((each) => each === document.activeElement),
        );
      await page.keyboard.press("Tab");
      expect((await focused()) === 0, "Tab does not go to the first span");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowDown");
      expect((await focused()) === 2, `the focus is on ${await focused()}`);
      await page.keyboard.press("Enter");
      await hide.waitFor();
      await page.keyboard.press("Enter");
      expect((await hide.count()) === 0, "Enter does not close it");
      await page.keyboard.press("Space");
      await hide.waitFor();
      await page.keyboard.press("Escape");
      expect((await hide.count()) === 0, "Escape does not close it");
      expect((await focused()) === 2, "the focus moved with the details");
      await page.keyboard.press("Home");
      await page.keyboard.press("ArrowLeft");
      await settle(page);
      expect((await rows.count()) === 1, "Left does not fold");
      await page.keyboard.press("ArrowRight");
      await settle(page);
      expect((await rows.count()) > 1, "Right does not open");
    },
  },
  {
    name: "the last of two thousand spans is one key away",
    at: worst("trace-waterfall", "2000 spans"),
    async run({ page, expect }) {
      const { trace } = parts(page);
      const rows = trace.locator('[data-slot="waterfall-row"]');
      expect((await rows.count()) === 200, `${await rows.count()} rows`);
      await trace.getByRole("button", { name: /^Show more/ }).click();
      expect((await rows.count()) === 400, `${await rows.count()} rows`);
      await rows.first().focus();
      await page.keyboard.press("End");
      await settle(page);
      const last = await page.evaluate(
        () => document.activeElement?.ariaRowIndex,
      );
      expect(last === "2001", `the focus is on row ${last}`);
      await page.evaluate(() => scrollTo(0, 0));
    },
  },
  {
    name: "the focus goes back to the span when Hide goes",
    at: item("trace-waterfall", "failed"),
    async run({ page, expect }) {
      const { trace } = parts(page);
      const rows = trace.locator('[data-slot="waterfall-row"]');
      await rows.nth(1).click();
      await trace.getByRole("button", { name: "Hide" }).focus();
      await page.keyboard.press("Enter");
      await settle(page);
      expect(
        await rows.nth(1).evaluate((each) => each === document.activeElement),
        "the focus is not on the span",
      );
    },
  },
  {
    name: "a span that starts open is in the page, however far down",
    at: worst("trace-waterfall", "2000 spans, one open"),
    async run({ page, expect }) {
      const { trace } = parts(page);
      await trace.getByRole("button", { name: "Hide" }).waitFor();
      const rows = trace.locator('[data-slot="waterfall-row"]');
      const count = await rows.count();
      await trace.getByRole("button", { name: /^Show more/ }).click();
      expect((await rows.count()) === count + 200, `from ${count}`);
      await page.evaluate(() => scrollTo(0, 0));
      await away(page);
    },
  },
  {
    name: "a request is copied, and its stack opens",
    at: item("request-details", "failed"),
    async run({ page, expect }) {
      const { details } = parts(page);
      await page
        .context()
        .grantPermissions(["clipboard-read", "clipboard-write"]);
      await details.getByRole("button", { name: "Copy the request" }).click();
      const says = details.getByText("Copied", { exact: true });
      await says.waitFor({ state: "attached" });
      const copied = await page.evaluate(() => navigator.clipboard.readText());
      expect(copied.startsWith("POST /api/orders\nStatus: 500"), copied);
      await says.waitFor({ state: "detached", timeout: 3000 });
      await details.getByText("Stack trace").click();
      await details.getByText("at charge").waitFor();
      await away(page);
    },
  },
  {
    name: "a copy that fails says so",
    at: item("request-details", "failed"),
    async run({ page }) {
      const { details } = parts(page);
      await page.evaluate(() =>
        Object.defineProperty(navigator, "clipboard", { value: undefined }),
      );
      await details.getByRole("button", { name: "Copy the request" }).click();
      await details
        .getByText("Could not copy", { exact: true })
        .waitFor({ state: "attached" });
    },
  },
  {
    name: "more log lines come with a press",
    at: worst("request-details", "2000 log lines"),
    async run({ page, expect }) {
      const { details } = parts(page);
      const lines = details.getByRole("listitem");
      expect((await lines.count()) === 100, `${await lines.count()} lines`);
      await details.getByRole("button", { name: /1,900 lines left/ }).click();
      expect((await lines.count()) === 600, `${await lines.count()} lines`);
      await page.evaluate(() => {
        const props = window.initialProps as { request: object };
        const request = { ...props.request, id: "another" };
        window.redraw({ ...props, request });
      });
      await settle(page);
      expect(
        (await lines.count()) === 100,
        `another request starts with ${await lines.count()} lines`,
      );
      await away(page);
    },
  },
  {
    name: "what still runs gets older by itself, and stops when it is done",
    at: item("request-details", "running"),
    clock: true,
    async run({ page, expect }) {
      const { details } = parts(page);
      const took = async () => {
        await page.clock.runFor(100);
        return (await details.getByText(/so far$/).innerText()).split(" ")[0]!;
      };
      await page.evaluate(() => {
        const props = window.initialProps as { request: object };
        const request = { ...props.request, startedAt: Date.now() - 5000 };
        window.initialProps = { request, logs: [] };
        window.redraw(window.initialProps);
      });
      expect((await took()) === "5s", `it says ${await took()}`);
      await page.clock.runFor(10_000);
      expect((await took()) === "15s", `later it says ${await took()}`);
      await page.evaluate(() => {
        const props = window.initialProps as { request: object };
        window.redraw({
          logs: [],
          request: { ...props.request, durationMs: 15_300, status: 200 },
        });
      });
      await page.clock.runFor(1000);
      await details.getByText("15.3s").waitFor();
    },
  },
  ...[
    item("traffic-chart", "live"),
    item("traffic-chart", "gap"),
    item("trace-waterfall", "failed"),
    item("metric-card", "rate"),
    item("filter-panel", "open"),
    item("response-viewer", "answer"),
    item("log-volume", "live"),
    item("log-volume", "gap"),
    item("response-chart", "down"),
  ].map(solid),
];
