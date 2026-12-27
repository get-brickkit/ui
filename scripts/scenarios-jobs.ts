import type { Page } from "playwright";
import { away, item, redraw, settle, type Scenario } from "./scenarios";

/* What people do with the job items and their kit, beside `scenarios.ts`. */

const parts = (page: Page) => {
  const list = page.locator("[data-brick=job-list]");
  return {
    title: () => page.locator("h2[aria-live]").innerText(),
    queues: page.locator("[data-brick=queue-overview]"),
    list,
    rows: list.locator("[data-job]"),
    details: page.locator("[data-brick=job-details]"),
    failed: page.locator("[data-brick=failed-jobs]"),
    schedule: page.locator("[data-brick=job-schedule]"),
    search: list.getByRole("searchbox"),
    state: (name: string) =>
      list.getByRole("group", { name: "State" }).getByRole("button", { name }),
  };
};
const names = (page: Page) =>
  parts(page).rows.evaluateAll((rows) =>
    rows.map((row) => (/job_\d+/.exec(row.textContent!) ?? ["?"])[0]).join(),
  );
type Row = { id: string } & Record<string, unknown>;
const jobsOf = (page: Page) =>
  page.evaluate(() => (window.initialProps as { jobs: Row[] }).jobs);

/** The kit as it runs, with a clock that the test moves. */
const running = { item: "jobs-kit", state: "paused" };
const go = async (page: Page) => {
  // On its own the clock goes on between two steps, and no two runs are the same.
  await page.clock.pauseAt(1_766_448_020_000);
  await page.evaluate(() => window.redraw({}));
  await pass(page, 1500);
};
const pass = async (page: Page, ms = 50) => {
  for (let left = ms; left > 0; left -= 10_000) {
    await page.clock.runFor(Math.min(left, 10_000));
  }
};
/** Stops the screen before the clock goes on, for the picture. */
const stop = async (page: Page) => {
  await page.evaluate(() => window.redraw({ paused: true }));
  await pass(page);
  await page.clock.resume();
};

export const JOB_SCENARIOS: Scenario[] = [
  {
    name: "a job opens in its place, and the keys walk through the list",
    at: item("job-list", "jobs"),
    async run({ page, expect }) {
      const { rows, search, list } = parts(page);
      await page.keyboard.press("/");
      expect(
        await search.evaluate((each) => each === document.activeElement),
        "/ does not go to the search",
      );
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Enter");
      await settle(page);
      expect(
        (await rows.nth(1).getAttribute("aria-expanded")) === "true",
        "Enter did not open the second job",
      );
      await list.getByText("What you put here opens in its place.").waitFor();
      await page.keyboard.press("Escape");
      await settle(page);
      expect(
        (await list.locator("[aria-expanded=true]").count()) === 0,
        "Escape did not close it",
      );
      expect(
        await rows.nth(1).evaluate((each) => each === document.activeElement),
        "the focus went away",
      );
      await page.keyboard.press("ArrowUp");
      await page.keyboard.press("ArrowUp");
      expect(
        await search.evaluate((each) => each === document.activeElement),
        "Up does not go back to the search",
      );
    },
  },
  {
    name: "the list holds still while somebody reads, and says what is new",
    at: item("job-list", "jobs"),
    async run({ page, expect }) {
      const { rows, list } = parts(page);
      const before = await names(page);
      await rows.nth(2).hover();
      await settle(page);
      const jobs = await jobsOf(page);
      const started = jobs[1]!.tries as Array<Record<string, unknown>>;
      const fresh = {
        ...jobs[1]!,
        id: "job_99999",
        tries: [{ ...started[0]!, startedAt: Date.now() * 2 }],
      };
      // The first one changes its state as well.
      const changed = jobs.map((each, index) =>
        index === 0 ? { ...each, state: "stopped" } : each,
      );
      await redraw(page, { jobs: [fresh, ...changed] });
      expect((await names(page)) === before, "a new job moved the others");
      await list.getByText("Somebody stopped it").waitFor();
      await list.getByRole("button", { name: "Show 1 new job" }).click();
      await settle(page);
      expect(
        (await names(page)).startsWith("job_99999"),
        "the new job is not there",
      );
      await away(page);
      await settle(page);
      await list.getByText("The latest start first").waitFor();
    },
  },
  {
    name: "a state, a search and what is left of them",
    at: item("job-list", "jobs"),
    async run({ page, expect }) {
      const { state, rows, search, list } = parts(page);
      await state("Failed").click();
      await settle(page);
      expect((await rows.count()) === 3, `${await rows.count()} failed`);
      await search.fill("no such thing");
      await settle(page);
      await list.getByText("No job is here now").waitFor();
      await list.getByRole("button", { name: "Show all jobs" }).click();
      await settle(page);
      expect((await search.inputValue()) === "", "the search is still there");
      expect((await rows.count()) > 3, "not all jobs are back");
      await search.fill("worker-2");
      await page.keyboard.press("Escape");
      await settle(page);
      expect((await search.inputValue()) === "", "Escape left the search");
    },
  },
  {
    name: "a change does not move what is around it",
    at: item("job-details", "retrying"),
    async run({ page, expect }) {
      const { details } = parts(page);
      const top = async () =>
        (await details.getByRole("list", { name: "Tries" }).boundingBox())!.y;
      const before = await top();
      const job = await page.evaluate(
        () => (window.initialProps as { job: Row }).job,
      );
      for (const change of [
        { asked: true },
        { job: { ...job, nextAt: 0 } },
        { job: { ...job, state: "failed" } },
      ]) {
        await redraw(page, change);
        expect((await top()) === before, `${JSON.stringify(change)} moved it`);
      }
    },
  },
  {
    name: "the runs are read by pointer and by keys",
    at: item("job-schedule", "missed"),
    async run({ page, expect }) {
      const { schedule } = parts(page);
      const runs = schedule.getByRole("slider", {
        name: "Runs of nightly-report",
      });
      await runs.focus();
      await page.keyboard.press("Shift+Tab");
      await page.keyboard.press("Tab");
      for (let at = 0; at < 6; at++) await page.keyboard.press("ArrowLeft");
      await settle(page);
      const says = (await runs.getAttribute("aria-valuetext"))!;
      expect(says.includes("never started"), `it says ${says}`);
      await schedule.getByText(says).waitFor();
      await page.keyboard.press("Tab");
      const box = (await runs.boundingBox())!;
      await page.mouse.move(box.x + 2, box.y + 5);
      await settle(page);
      expect(
        (await runs.getAttribute("aria-valuenow")) === "1",
        "the pointer does not read the first run",
      );
      await away(page);
      await settle(page);
      await schedule.getByText("Never started on").waitFor();
    },
  },
  {
    name: "a press asks once, and the server decides",
    at: running,
    clock: true,
    async run({ page, expect }) {
      await go(page);
      const { queues, title } = parts(page);
      await queues.getByRole("button", { name: "Pause images" }).dblclick();
      await pass(page);
      const asked = queues.getByRole("button", { name: "Asked images" });
      expect((await asked.count()) === 1, "it does not say Asked");
      expect(
        !(await queues.innerText()).includes("by you"),
        "it shows an outcome that nobody has confirmed",
      );
      await pass(page, 1500);
      await queues.getByText(/^Paused .* by you$/).waitFor();
      await queues.getByRole("button", { name: "Go on images" }).waitFor();
      expect((await title()).includes("behind"), await title());
      await stop(page);
    },
  },
  {
    name: "what failed runs again, and it says how that went",
    at: running,
    clock: true,
    async run({ page, expect }) {
      await go(page);
      const { failed, rows, search, title } = parts(page);
      await failed.getByRole("button", { name: "Look at them" }).nth(1).click();
      await pass(page);
      expect(
        (await search.inputValue()) === "This order does not exist",
        "the reason is not in the search",
      );
      expect((await rows.count()) === 4, `${await rows.count()} jobs`);
      // The mail server comes back after a minute and a half.
      await pass(page, 130_000);
      await pass(page);
      expect((await title()) === "receipts is catching up", await title());
      await failed.getByRole("button", { name: /^Run all/ }).click();
      await pass(page, 30_000);
      await pass(page);
      const says = await failed.innerText();
      expect(/ran again: \d+ worked\./.test(says), `it says ${says}`);
      await stop(page);
    },
  },
  {
    name: "without a connection the numbers stand still, and nothing can be pressed",
    at: running,
    clock: true,
    async run({ page, expect }) {
      await go(page);
      const { queues, failed, title } = parts(page);
      await page.context().setOffline(true);
      await pass(page, 1000);
      const numbers = await queues.innerText();
      await pass(page, 8000);
      expect((await title()) === "We lost the connection", await title());
      expect((await queues.innerText()) === numbers, "the numbers move");
      await page.getByText("This is how it was 9 seconds ago.").waitFor();
      const run = failed.getByRole("button", { name: /^Run all/ });
      expect(!(await run.isEnabled()), "it can still be pressed");
      await page.context().setOffline(false);
      await pass(page, 1500);
      expect((await title()).includes("behind"), await title());
      expect(await run.isEnabled(), "it cannot be pressed again");
      await stop(page);
    },
  },
];
