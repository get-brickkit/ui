import type { Page } from "playwright";
import { away, item, redraw, settle, worst, type Scenario } from "./scenarios";

/* What people do with the job items and their kit, beside `scenarios.ts`. */

const parts = (page: Page) => {
  const list = page.locator("[data-brick=job-list]");
  return {
    title: () => page.locator("h2:has(+ [aria-live])").innerText(),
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
    name: "Escape in the search closes the open job first, and then clears it",
    at: item("job-list", "jobs"),
    async run({ page, expect }) {
      const { rows, search, list } = parts(page);
      await search.fill("resize");
      await rows.first().click();
      await search.focus();
      await page.keyboard.press("Escape");
      await settle(page);
      const open = list.locator("[aria-expanded=true]");
      expect((await open.count()) === 0, "the job is still open");
      expect((await search.inputValue()) === "resize", "the search is gone");
      expect(
        await search.evaluate((each) => each === document.activeElement),
        "the focus left the search",
      );
      await page.keyboard.press("Escape");
      await settle(page);
      expect((await search.inputValue()) === "", "the search is still there");
    },
  },
  {
    name: "the order holds for a pointer that waited over an empty list",
    at: item("job-list", "empty"),
    async run({ page, expect }) {
      const { list } = parts(page);
      await list.hover();
      await settle(page);
      const job = (id: string, startedAt: number) => ({
        id,
        name: "sync",
        queue: "q",
        state: "running",
        addedAt: 1,
        tries: [{ startedAt, endedAt: null }],
      });
      await redraw(page, { jobs: [job("job_1", 5)] });
      await redraw(page, { jobs: [job("job_2", 9), job("job_1", 5)] });
      expect((await names(page)) === "job_1", "the row under it moved");
      await list.getByRole("button", { name: "Show 1 new job" }).waitFor();
    },
  },
  {
    name: "all of a long reason, and the focus stays with it",
    at: worst("failed-jobs", "200 reasons"),
    async run({ page, expect }) {
      const { failed } = parts(page);
      const whole = failed.getByRole("button", { name: "Show all of it" });
      const before = await whole.count();
      await whole.first().focus();
      await page.keyboard.press("Enter");
      await settle(page);
      expect((await whole.count()) === before - 1, "it is still cut");
      expect(
        await failed
          .getByRole("heading", { level: 3 })
          .first()
          .evaluate((each) => each === document.activeElement),
        "the focus went away",
      );
    },
  },
  {
    name: "the last of the reasons take the focus when the button goes",
    at: worst("failed-jobs", "200 reasons"),
    async run({ page, expect }) {
      const { failed } = parts(page);
      const groups = await page.evaluate(
        () => (window.initialProps as { groups: Row[] }).groups,
      );
      await redraw(page, { groups: groups.slice(0, 8) });
      await failed.getByRole("button", { name: /^Show more of/ }).focus();
      await page.keyboard.press("Enter");
      await settle(page);
      expect(
        await failed
          .getByRole("heading", { level: 3 })
          .nth(6)
          .evaluate((each) => each === document.activeElement),
        "the focus went away",
      );
    },
  },
  ...(
    [
      ["queue-overview", "behind", "queues", "name", 50],
      ["job-schedule", "missed", "schedules", "id", 20],
    ] as const
  ).map(([name, state, prop, key, atOnce]): Scenario => ({
    name: `the last "Show more" of ${name} gives the focus to what it showed`,
    at: item(name, state),
    async run({ page, expect }) {
      const some = await page.evaluate(
        (each) =>
          (window.initialProps as unknown as Record<string, Row[]>)[each]![0]!,
        prop,
      );
      await redraw(page, {
        [prop]: Array.from({ length: atOnce + 5 }, (_, at) => ({
          ...some,
          [key]: `${prop}-${at}`,
        })),
      });
      const box = page.locator(`[data-brick=${name}]`);
      await box.getByRole("button", { name: /^Show more of/ }).focus();
      await page.keyboard.press("Enter");
      await settle(page);
      expect(
        await box
          .getByRole("heading", { level: 3 })
          .nth(atOnce)
          .evaluate((each) => each.contains(document.activeElement)),
        "the focus went away",
      );
    },
  })),
  {
    name: "the earlier tries take the focus when the button goes",
    at: item("job-details", "retrying"),
    async run({ page, expect }) {
      const { details } = parts(page);
      const job = await page.evaluate(
        () => (window.initialProps as { job: Row }).job,
      );
      const [first] = job.tries as Row[];
      await redraw(page, {
        job: { ...job, tries: Array.from({ length: 12 }, () => first) },
      });
      await details.getByRole("button", { name: /^Show more of/ }).focus();
      await page.keyboard.press("Enter");
      await settle(page);
      expect(
        await details
          .getByRole("list", { name: "Tries" })
          .evaluate((each) => each === document.activeElement),
        "the focus went away",
      );
    },
  },
  {
    name: "the answer of a server search comes in under the pointer",
    at: item("job-list", "jobs"),
    async run({ page, expect }) {
      const { rows, search } = parts(page);
      const [first] = await jobsOf(page);
      await rows.nth(2).hover();
      await settle(page);
      // Every job has this word, so nothing changes before the answer.
      await search.fill("job");
      await settle(page);
      await redraw(page, { jobs: [{ ...first!, id: "job_77777" }] });
      expect((await names(page)) === "job_77777", await names(page));
    },
  },
  {
    name: "a row that is gone does not hold the list for the keys",
    at: item("job-list", "jobs"),
    async run({ page, expect }) {
      const { rows, list } = parts(page);
      const jobs = await jobsOf(page);
      await away(page);
      await page.keyboard.press("/");
      await page.keyboard.press("ArrowDown");
      await settle(page);
      await list.getByText("The order stays while you read").waitFor();
      const id = /job_\d+/.exec((await rows.first().textContent())!)![0];
      await redraw(page, { jobs: jobs.filter((each) => each.id !== id) });
      await list.getByText("The latest start first").waitFor();
      expect(!(await names(page)).includes(id), "the job is still there");
    },
  },
  {
    name: "a job that is gone does not hold the list",
    at: item("job-list", "open"),
    async run({ page, expect }) {
      const jobs = await jobsOf(page);
      await away(page);
      await redraw(page, { jobs: jobs.slice(1) });
      await parts(page).list.getByText("The latest start first").waitFor();
      expect((await names(page)) !== "", "there is no job");
    },
  },
  {
    name: "the pointer reads the run that it is over, also with few of them",
    at: item("job-schedule", "missed"),
    async run({ page, expect }) {
      const all = await page.evaluate(
        () =>
          (window.initialProps as { schedules: Array<{ runs: unknown[] }> })
            .schedules,
      );
      await redraw(page, {
        schedules: [{ ...all[0]!, runs: all[0]!.runs.slice(-4) }],
      });
      const runs = page.getByRole("slider");
      const second = (await runs.locator("i").nth(1).boundingBox())!;
      await page.mouse.move(second.x + second.width / 2, second.y + 5);
      await settle(page);
      const at = await runs.getAttribute("aria-valuenow");
      expect(at === "2", `it reads run ${at}`);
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
      // The numbers over the list are those of the queue, and not of what is loaded.
      await queues
        .getByRole("button", { name: "receipts", exact: true })
        .click();
      await pass(page);
      const waits = await parts(page).state("Waiting").innerText();
      expect(/^1,\d{3}/.test(waits), `it says ${waits}`);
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
      const { failed, rows, title, details } = parts(page);
      await failed.getByRole("button", { name: "Look at them" }).nth(1).click();
      await pass(page);
      await page.getByText("Only This order does not exist").waitFor();
      expect((await rows.count()) === 4, `${await rows.count()} jobs`);
      // It is not a failed one any more, and stays open to show how it goes.
      await rows.first().click();
      await pass(page);
      await details.getByRole("button", { name: "Run again" }).click();
      await pass(page, 1500);
      expect((await details.count()) === 1, "the job went away");
      await page.keyboard.press("Escape");
      await pass(page);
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
