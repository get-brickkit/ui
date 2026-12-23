import type { Locator, Page } from "playwright";
import {
  away,
  item,
  redraw,
  settle,
  worst,
  type Scenario,
  swipeFrom as swipe,
} from "./scenarios";

/* What people do with the log items and their kit, beside `scenarios.ts`. */

const parts = (page: Page) => {
  const stream = page.locator("[data-brick=log-stream]");
  const volume = page.locator("[data-brick=log-volume]");
  return {
    search: page.getByRole("searchbox", { name: "Search the lines" }),
    volume,
    level: (name: string) =>
      volume.getByRole("button", { name: new RegExp(`${name}$`) }),
    start: volume.getByRole("slider", { name: "Start of the window" }),
    end: volume.getByRole("slider", { name: "End of the window" }),
    stream,
    rows: stream.locator("[data-line]"),
    open: stream.locator("[data-open]"),
    /** The index of the row with the focus, or what else has it. */
    focused: () =>
      page.evaluate(() => {
        const at = document.activeElement as HTMLElement;
        return at.dataset.line ?? at.getAttribute("aria-label") ?? at.tagName;
      }),
  };
};
type Line = { id: string; at: number; level: string; message: string };
const say = (page: Page, count: number, more: Partial<Line> = {}) =>
  page.evaluate(
    ([many, other]) => {
      const props = window.initialProps as { lines: Line[] };
      const newest = props.lines[0]!;
      const fresh = Array.from({ length: many }, (_, index) => ({
        ...newest,
        id: `fresh ${index}`,
        at: newest.at + 1000 * (index + 1),
        ...other,
      }));
      window.redraw({ ...props, lines: [...props.lines, ...fresh] });
    },
    [count, more] as const,
  );
/** Counts the rows that come in with the colour of a new line, from now on. */
const flashes = async (stream: Locator) => {
  const count = await stream.evaluateHandle((root) => {
    const seen = { rows: 0 };
    new MutationObserver((changes) => {
      for (const { addedNodes } of changes)
        for (const node of addedNodes)
          if (node instanceof Element)
            seen.rows += node.querySelectorAll("[class*='starting:']").length;
    }).observe(root, { childList: true, subtree: true });
    return seen;
  });
  return () => count.evaluate(({ rows }) => rows);
};
const inWindow = (page: Page) =>
  page.evaluate(() => {
    const { top, bottom } = document.activeElement!.getBoundingClientRect();
    return top >= 0 && bottom <= innerHeight;
  });
const plotOf = async (page: Page) =>
  (await parts(page).start.locator("..").boundingBox())!;

export const LOG_SCENARIOS: Scenario[] = [
  {
    name: "a line is found, opened and closed with the keys alone",
    at: item("logs-kit", "paused"),
    async run({ page, expect }) {
      const { search, rows, open, focused } = parts(page);
      await page.keyboard.press("/");
      expect((await focused()) === "Search the lines", "/ did not go there");
      await page.keyboard.type("level:error");
      await settle(page);
      const levels = await rows.allInnerTexts();
      expect(
        levels.length > 3 && levels.every((each) => /error/.test(each)),
        `${levels.length} rows, not all of them errors`,
      );
      await page.keyboard.press("ArrowDown");
      expect((await focused()) === "0", `Down goes to ${await focused()}`);
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowDown");
      await settle(page);
      expect((await focused()) === "2", `then to ${await focused()}`);
      await page.keyboard.press("Enter");
      await open.getByRole("heading", { level: 3 }).waitFor();
      await page.keyboard.press("Tab");
      await page.keyboard.press("Escape");
      await settle(page);
      expect((await open.count()) === 0, "Escape did not close it");
      expect((await focused()) === "2", `the focus is on ${await focused()}`);
      await page.keyboard.press("Home");
      await settle(page);
      await page.keyboard.press("ArrowUp");
      expect((await focused()) === "Search the lines", "Up does not go back");
      await page.keyboard.press("Escape");
      expect((await search.inputValue()) === "", "Escape did not clear it");
    },
  },
  {
    name: "a value that is pressed is searched for",
    at: item("logs-kit", "paused"),
    async run({ page, expect }) {
      const { search, rows, open, focused } = parts(page);
      await search.fill("stripe");
      await settle(page);
      await rows.nth(1).click();
      const only = open.getByRole("button", { name: "Only this request" });
      const link = open.getByRole("link", { name: "Open the trace" });
      expect(
        (await link.getAttribute("href")) === "/kits/requests",
        "the link goes nowhere",
      );
      const order = open.getByRole("button", { name: /^ord_/ });
      const value = await order.innerText();
      await order.click();
      await settle(page);
      expect(
        (await search.inputValue()) === `order:${value}`,
        `the search is ${await search.inputValue()}`,
      );
      expect((await open.count()) === 0, "the line is still open");
      expect((await focused()) === "Log lines", `it is at ${await focused()}`);
      expect((await rows.count()) > 0, "it does not find its own line");
      await rows.first().click();
      await only.click();
      await settle(page);
      expect(/^trace:\w+$/.test(await search.inputValue()), "no trace");
      expect((await rows.count()) === 1, `${await rows.count()} rows`);
      await away(page);
    },
  },
  {
    name: "a search without a line says so, and can be cleared",
    at: item("logs-kit", "paused"),
    async run({ page, expect }) {
      const { search, stream, rows, level } = parts(page);
      await search.fill("nothing like this <b>");
      await stream.getByText("No line matches").waitFor();
      expect(
        /^0\s+Error$/.test(await level("Error").innerText()),
        "the levels still count",
      );
      await stream.getByRole("button", { name: "Clear the search" }).click();
      await settle(page);
      expect((await search.inputValue()) === "", "the search is still there");
      expect((await rows.count()) > 10, "the lines are not back");
      await away(page);
    },
  },
  {
    name: "a level and a service change the bars and the lines",
    at: item("logs-kit", "paused"),
    async run({ page, expect }) {
      const { rows, level, volume } = parts(page);
      const bars = () => volume.locator("[aria-hidden] > i[style]").count();
      const before = await bars();
      const count = await level("Info").innerText();
      await level("Info").click();
      expect(
        (await level("Info").getAttribute("aria-pressed")) === "false",
        "Info is still on",
      );
      expect((await bars()) < before, "its bars are still there");
      expect((await level("Info").innerText()) === count, "its number is gone");
      expect(
        (await rows.allInnerTexts()).every((each) => !/\binfo\b/.test(each)),
        "its lines are still there",
      );
      await volume.getByRole("radio", { name: "payments" }).click();
      await settle(page);
      expect(
        (await rows.allInnerTexts()).every((each) => /payments/.test(each)),
        "there are lines of other services",
      );
      await away(page);
    },
  },
  {
    name: "a window of the volume is dragged, moved with the keys and cleared",
    at: item("logs-kit", "paused"),
    async run({ page, expect }) {
      const { volume, start, end, rows } = parts(page);
      const newest = await rows.first().innerText();
      const box = await plotOf(page);
      await page.mouse.move(box.x + box.width * 0.605, box.y + 40);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.695, box.y + 40, {
        steps: 5,
      });
      await page.mouse.up();
      expect(
        (await start.getAttribute("aria-valuenow")) === "36" &&
          (await end.getAttribute("aria-valuenow")) === "42",
        "the window is another one",
      );
      expect((await rows.first().innerText()) !== newest, "the same lines");
      await end.focus();
      await page.keyboard.press("ArrowRight");
      expect((await end.getAttribute("aria-valuenow")) === "43", "no key");
      expect(
        /next to it \d+ lines, \d+ errors/.test(
          (await end.getAttribute("aria-valuetext"))!,
        ),
        `an edge says ${await end.getAttribute("aria-valuetext")}`,
      );
      await volume.getByRole("button", { name: "Show all of it" }).focus();
      await page.keyboard.press("Enter");
      await volume.getByText("Drag to choose a time").waitFor({
        state: "detached",
      });
      expect((await rows.first().innerText()) === newest, "not all of it");
    },
  },
  {
    name: "lines whose levels are all hidden can be brought back",
    at: item("logs-kit", "paused"),
    async run({ page, expect }) {
      const { level, rows, stream } = parts(page);
      await rows.first().click();
      await away(page);
      for (const name of ["Error", "Warning", "Info"])
        await level(name).click();
      await settle(page);
      expect((await rows.count()) === 0, "lines are left");
      await stream.getByRole("button", { name: "Clear the search" }).click();
      await settle(page);
      expect((await rows.count()) > 0, "the lines did not come back");
    },
  },
  {
    name: "a stream holds still under the pointer, and says what is new",
    at: item("log-stream", "live"),
    async run({ page, expect }) {
      const { rows, stream } = parts(page);
      const top = () => rows.first().innerText();
      const before = await top();
      await rows.nth(3).hover();
      // Nothing shows that it holds still now.
      await page.waitForTimeout(150);
      await say(page, 12);
      await settle(page);
      expect((await top()) === before, "the lines moved under the pointer");
      const flashed = await flashes(stream);
      await stream.getByRole("button", { name: "12 new lines" }).click();
      await settle(page);
      expect((await top()) !== before, "the new lines are not there");
      expect(
        (await stream.getByRole("button", { name: /new line/ }).count()) === 0,
        "it still says that there are new ones",
      );
      expect((await flashed()) === 0, "lines that somebody asked for flash");
      await away(page);
      await say(page, 13);
      await settle(page);
      expect((await rows.count()) === 22, `${await rows.count()} rows`);
      expect((await flashed()) > 0, "a line that comes in has no colour");
    },
  },
  {
    name: "a stream holds still while the keys go through it",
    at: item("log-stream", "live"),
    async run({ page, expect }) {
      const { rows, stream } = parts(page);
      const second = await rows.nth(1).innerText();
      await rows.first().focus();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowUp");
      await say(page, 5);
      await settle(page);
      await page.keyboard.press("ArrowDown");
      await settle(page);
      const at = await page.evaluate(
        () => (document.activeElement as HTMLElement).innerText,
      );
      expect(at === second, `the focus is on ${at}`);
      await stream.getByRole("button", { name: "5 new lines" }).waitFor();
    },
  },
  {
    name: "a stream holds still while a line is open, with what is around it",
    at: item("log-stream", "live"),
    async run({ page, expect }) {
      const { rows, open, stream } = parts(page);
      await rows.first().click();
      await away(page);
      const before = await open.innerText();
      await say(page, 1);
      await stream.getByRole("button", { name: "1 new line" }).waitFor();
      expect((await open.innerText()) === before, "what is open changed");
      // The button is over the middle of it.
      await rows.first().click({ position: { x: 40, y: 12 } });
      await settle(page);
      expect((await open.count()) === 0, "a second press did not close it");
      await away(page);
      await settle(page);
      expect((await rows.count()) === 10, `${await rows.count()} rows`);
    },
  },
  {
    name: "an error that repeats counts up in its row, and info never folds",
    at: item("log-stream", "live"),
    async run({ page, expect }) {
      const { rows } = parts(page);
      await say(page, 3, { level: "error", message: "it broke" });
      await settle(page);
      expect(/3 times/.test(await rows.first().innerText()), "not 3 times");
      const row = await rows.first().elementHandle();
      await say(page, 4, { level: "error", message: "it broke" });
      await settle(page);
      expect(/4 times/.test(await rows.first().innerText()), "not 4 times");
      expect(
        await row!.evaluate((each) => each.isConnected),
        "it is another row",
      );
      await say(page, 4);
      await settle(page);
      expect((await rows.count()) === 13, `${await rows.count()} rows`);
      expect(
        !/times/.test(await rows.first().innerText()),
        "info lines are folded",
      );
    },
  },
  {
    name: "ten thousand lines stay few in the page, and what is open stays",
    at: worst("log-stream", "10000 lines"),
    async run({ page, expect }) {
      const { rows, stream, open, focused } = parts(page);
      const more = stream.getByRole("button", { name: /^Show more of the/ });
      expect(
        /the 9,9\d\d lines left/.test(await more.innerText()),
        await more.innerText(),
      );
      await page.evaluate(() => scrollTo(0, 0));
      for (let press = 0; press < 12 && (await more.count()) > 0; press++) {
        await more.click();
        await settle(page);
        expect((await rows.count()) < 80, `${await rows.count()} rows`);
      }
      const last = await stream
        .locator("[aria-setsize]")
        .first()
        .evaluate((each) => Number(each.ariaSetSize));
      expect(last > 8000, `only ${last} rows can be reached`);
      await rows.last().focus();
      await page.keyboard.press("Home");
      await settle(page);
      expect((await focused()) === "0", `Home goes to ${await focused()}`);
      await page.keyboard.press("End");
      await settle(page);
      expect(
        (await focused()) === String(last - 1),
        `End goes to ${await focused()} of ${last}`,
      );
      expect(await inWindow(page), "the row is not in view");
      await page.keyboard.press("Home");
      await settle(page);
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await open.waitFor();
      await page.evaluate(() => scrollTo(0, 100_000));
      await settle(page);
      expect((await open.count()) === 1, "what was open is gone");
      expect((await focused()) === "1", "the focus is gone");
      expect((await rows.count()) < 80, `${await rows.count()} rows`);
      const row = rows.nth(20);
      const text = await row.innerText();
      const before = (await row.boundingBox())!.y;
      // The one above closes, and this one stays under the pointer.
      await row.click();
      await settle(page);
      const pressed = page.locator("[data-line][aria-expanded=true]");
      expect((await open.count()) === 1, "two are open");
      expect(
        (await pressed.innerText()).split("\n")[0] === text.split("\n")[0],
        "another line opened",
      );
      const moved = (await pressed.boundingBox())!.y - before;
      expect(Math.abs(moved) < 2, `it moved by ${moved}px`);
      await away(page);
    },
  },
  {
    name: "a wheel over the lines moves the page, and they hold still then",
    at: item("logs-kit", "paused"),
    async run({ page, expect }) {
      const { rows, stream } = parts(page);
      await page.setViewportSize({ width: 1280, height: 700 });
      await rows.nth(3).hover();
      await page.mouse.wheel(0, 600);
      await page.waitForTimeout(300);
      const top = await page.evaluate(() => scrollY);
      expect(top === 600, `the page is at ${top}`);
      const boxes = await stream.evaluate(
        (each) =>
          [each, ...each.querySelectorAll("*")].filter(
            (box) =>
              /auto|scroll/.test(getComputedStyle(box).overflowY) &&
              box.scrollHeight > box.clientHeight,
          ).length,
      );
      expect(boxes === 0, `${boxes} boxes in it scroll by themselves`);
      await away(page);
      await page.evaluate(() => scrollTo(0, 0));
    },
  },
  {
    name: "another search starts at the top of the lines",
    at: worst("log-stream", "10000 lines"),
    async run({ page, expect }) {
      const { stream, rows } = parts(page);
      await page.evaluate(() => scrollTo(0, 1000));
      await settle(page);
      await rows.nth(12).hover();
      await redraw(page, { resetKey: "another" });
      const top = (await stream.boundingBox())!.y;
      expect(Math.abs(top) < 60, `the lines start at ${top}px`);
      await away(page);
    },
  },
  {
    name: "a line is copied as JSON",
    at: item("log-stream", "open"),
    async run({ page, expect }) {
      const { open } = parts(page);
      await page
        .context()
        .grantPermissions(["clipboard-read", "clipboard-write"]);
      await open.getByRole("button", { name: "Copy as JSON" }).click();
      await open.getByRole("status").getByText("Copied").waitFor({
        state: "attached",
      });
      const copied = await page.evaluate(() => navigator.clipboard.readText());
      expect(JSON.parse(copied).id === "line_12", copied);
      await away(page);
    },
  },
  {
    name: "a finger opens a line, and the phone scrolls through it",
    at: item("logs-kit", "paused"),
    phone: true,
    async run({ page, expect }) {
      const { rows, open, volume } = parts(page);
      const box = (await rows.nth(4).boundingBox())!;
      await swipe(page, box.x + 60, box.y + 20, -300);
      expect(
        (await page.evaluate(() => scrollY)) > 100,
        "a finger on the lines does not move the page",
      );
      // The page glides on for a moment.
      await page.waitForTimeout(800);
      await page.evaluate(() => scrollTo(0, 0));
      await settle(page);
      expect((await open.count()) === 0, "moving the page opened a line");
      await rows.nth(2).tap();
      await open.getByText("Just before and after").waitFor();
      const heights = await rows.evaluateAll((all) =>
        all.map((each) => each.getBoundingClientRect().height),
      );
      expect(
        heights.every((each) => each === 62),
        `rows of ${[...new Set(heights)].join()}px`,
      );
      await rows.nth(2).tap();
      await settle(page);
      expect((await open.count()) === 0, "a second tap did not close it");
      await volume.getByRole("radio", { name: "worker" }).tap();
      await settle(page);
      expect(
        (await rows.allInnerTexts()).every((each) => /worker/.test(each)),
        "there are lines of other services",
      );
      await page.evaluate(() => scrollTo(0, 0));
      await settle(page);
    },
  },
];
