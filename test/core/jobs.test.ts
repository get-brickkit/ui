import { expect, it } from "vitest";
import {
  countJobs,
  findJobs,
  groupFailures,
  groupText,
  heldJobs,
  historyBars,
  isOverdue,
  jobFacts,
  jobsAhead,
  jobHeading,
  jobsHeadline,
  reasonText,
  runKey,
  jobText,
  lastsText,
  missedRun,
  nameParts,
  nextText,
  oldestText,
  readJobs,
  queueText,
  scheduleText,
  shortCount,
  sortJobs,
  tookText,
  tryRows,
  type FailedGroup,
  type HeldJobs,
  type Job,
  type JobQueue,
} from "~registry/core/jobs";
import { NOT_READING, type Reading } from "~registry/core/long-list";

const T = 1_798_000_000_000;
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const job = (id: string, more: Partial<Job> = {}): Job => ({
  id,
  name: "send-receipt",
  queue: "receipts",
  state: "running",
  addedAt: T - MINUTE,
  tries: [{ startedAt: T - 5 * SECOND, endedAt: null, worker: "worker-1" }],
  ...more,
});
const queue = (more: Partial<JobQueue> = {}): JobQueue => ({
  name: "receipts",
  waiting: 100,
  oldestAt: T - 6 * MINUTE,
  running: 1,
  failed: 0,
  paused: null,
  history: [70, 80, 90, 100],
  ...more,
});
const failedTry = {
  startedAt: T - 30 * SECOND,
  endedAt: T - 20 * SECOND,
  error: "refused",
};
const lostTry = {
  startedAt: T - 30 * SECOND,
  endedAt: T - 20 * SECOND,
  worker: "worker-2",
  lost: true,
};

it("says what a job does, and never that a lost one failed", () => {
  expect(jobText(job("1", { progress: 1 }), T)).toBe("99% done, on worker-1");
  const stalled = job("2", {
    state: "stalled",
    tries: [lostTry],
    nextAt: T + 12 * SECOND,
  });
  expect(jobText(stalled, T)).toBe(
    "Another worker takes over in 12s. worker-2 stopped answering",
  );
  expect(jobText(stalled, T + MINUTE)).toContain("takes over now");
  expect(jobHeading(stalled, T, null).text).toContain("may have finished");
  const [row] = tryRows(stalled, T, 10).rows;
  expect(row).toMatchObject({ title: "Lost" });
  const twice = job("3", {
    state: "done",
    tries: [lostTry, { startedAt: T - 9000, endedAt: T - 8000 }],
  });
  expect(jobText(twice, T)).toBe("Ran twice, after a worker went away");
  expect(tookText(twice, T)).toBe("1.00s");
  const three = { ...twice, tries: [lostTry, failedTry, twice.tries[1]!] };
  expect(jobText(three, T)).toBe("Ran 3 times, after a worker went away");
  expect(jobHeading(job("4", { state: "done", tries: [] }), T, null).text).toBe(
    "Nobody knows how long it took.",
  );
});

it("does not need the time, for a server", () => {
  for (const state of ["waiting", "retrying", "stalled", "running"] as const) {
    const each = job("1", { state, nextAt: T });
    expect(jobText(each, null)).not.toMatch(/\d+s|NaN|undefined/);
    expect(jobHeading(each, null, null).text).not.toMatch(/NaN|undefined/);
    expect(tryRows(each, null, 10).rows[0]!.size).toBe(0);
  }
});

it("puts the tries and the waits on one line of time", () => {
  const retrying = job("1", {
    state: "retrying",
    tries: [failedTry],
    nextAt: T + 10 * SECOND,
  });
  const { rows } = tryRows(retrying, T, 10);
  expect(rows.map(({ label, start, size }) => [label, start, size])).toEqual([
    ["Try 1", 0, 25],
    // It has waited for 20 of 30 seconds, and the rest is still empty.
    ["Wait", 25, 50],
  ]);
  expect(rows[1]!.note).toBe("10s left");
  for (const at of [T, T + 9 * SECOND, T + 60 * SECOND]) {
    for (const { start, size } of tryRows(retrying, at, 10).rows) {
      expect(start + size).toBeLessThanOrEqual(100.001);
    }
  }
});

it("shows the last tries of very many", () => {
  const tries = Array.from({ length: 5000 }, () => failedTry);
  const { rows, earlier } = tryRows(
    job("1", { state: "failed", tries }),
    T,
    10,
  );
  expect(earlier).toBe(4990);
  expect(rows).toHaveLength(10);
  expect(rows.at(-1)!.label).toBe("Try 5000");
});

it("sorts by the first start, so a new try does not move a job", () => {
  const early = job("early", {
    tries: [failedTry, { startedAt: T, endedAt: null }],
  });
  const late = job("late");
  const waits = [2, 1].map((at) =>
    job(`wait ${at}`, { state: "waiting", tries: [], addedAt: at }),
  );
  const all = [early, ...waits, late, late];
  expect(sortJobs(all, null).map(({ id }) => id)).toEqual(["late", "early"]);
  // A job that runs again goes first, although it was added last.
  expect(sortJobs(all, "waiting").map(({ id }) => id)).toEqual([
    "wait 2",
    "wait 1",
  ]);
  expect(jobsAhead(all, waits[1]!)).toBe(1);
  expect(countJobs(all)).toMatchObject({ running: 2, waiting: 2, done: 0 });
});

it("keeps the order that somebody reads, with each job as it is now", () => {
  const now = [job("new"), job("a", { state: "done" }), job("b")];
  const { shown, fresh } = heldJobs(
    now,
    [now[0]!, now[2]!],
    ["b", "a", "gone"],
  );
  expect(shown.map(({ id, state }) => `${id} ${state}`)).toEqual([
    "b running",
    "a done",
  ]);
  expect(fresh).toBe(1);
});

it("finds a job by its data, worker and error", () => {
  const all = [
    job("1", { data: { order: "ord_7" } }),
    job("2", { queue: "images", tries: [{ ...failedTry }] }),
  ];
  const ids = (search: string, of: string | null = null) =>
    findJobs(all, search, of).map(({ id }) => id);
  expect(ids("ORD_7 receipts")).toEqual(["1"]);
  expect(ids("refused")).toEqual(["2"]);
  expect(ids("", "images")).toEqual(["2"]);
  const path = job("3", { data: { path: 'C:\\tmp "x"' } });
  expect(findJobs([path], 'c:\\tmp "x"', null)).toHaveLength(1);
  const failed = ["", "refused", "refused twice"].map((error) =>
    job(error, { state: "failed", tries: [{ ...failedTry, error }] }),
  );
  for (const { id } of failed) {
    expect(findJobs(failed, "", null, id).map((each) => each.id)).toEqual([id]);
  }
});

it("says which queue is behind, and does not promise what it cannot know", () => {
  const say = (queues: JobQueue[], more = {}) =>
    jobsHeadline({ queues, jobs: [], failures: [], stepMs: 5000, ...more }, T);
  expect(say([queue()])).toEqual({
    // The clock does not move it.
    said: "receipts is behind",
    title: "receipts is 6 minutes behind",
    text: "100 jobs wait, and more come in than go out.",
  });
  expect(say([queue({ history: [130, 120, 110, 100] })])).toEqual({
    said: "receipts is catching up",
    title: "receipts is catching up",
    text: "100 jobs left. At this speed that takes about 50 seconds.",
  });
  // The same number for a while: it does not say that more come in.
  expect(say([queue({ history: [100, 100] })]).text).toBe("100 jobs wait.");
  expect(say([queue({ history: [] })]).title).toContain("behind");
  expect(say([queue({ paused: { at: T, by: "Li" } })]).title).toBe(
    "Every queue is paused",
  );
  expect(say([queue()], { disconnectedAt: T - 9000 }).text).toMatch(
    /9 seconds ago.*should go on/,
  );
  expect(say([]).title).toBe("No queues yet");
  const well = queue({ waiting: 0, oldestAt: null });
  const paused = queue({ name: "images", paused: { at: T, by: "Li" } });
  expect(say([well, paused])).toMatchObject({
    title: "images is paused",
    text: "The others keep up. Nothing failed.",
  });
});

it("groups what failed, and says how a rerun went", () => {
  const all = [1, 2, 3].map((at) =>
    job(String(at), {
      state: "failed",
      tries: [{ ...failedTry, error: at === 1 ? "gone" : "refused" }],
    }),
  );
  expect(groupFailures([...all, job("4")])).toMatchObject([
    { reason: "refused", count: 2 },
    { reason: "gone", count: 1 },
  ]);
  const group: FailedGroup = {
    reason: "refused",
    count: 0,
    firstAt: T,
    lastAt: 0,
    rerun: { total: 3, worked: 2, failed: 0 },
  };
  expect(groupText(group, T, true)).toBe(
    "3 jobs ran again: 2 worked, 1 still to come.",
  );
});

it("says what is wrong with a schedule, the worst first", () => {
  const with_ = (...states: Array<"done" | "failed" | "missed" | "skipped">) =>
    scheduleText(
      {
        id: "1",
        name: "report",
        every: "Every day",
        nextAt: T,
        runs: states.map((state, at) => ({ at, state })),
      },
      false,
    );
  expect(with_("missed", "done", "failed", "failed").text).toBe(
    "The last 2 failed",
  );
  expect(with_("failed", "done", "skipped").text).toBe("Every day");
  expect(with_("missed", "done")).toEqual({
    text: "Never started",
    tone: "waiting",
  });
  expect(with_().text).toBe("Every day");
});

it("writes lengths of time in whole words, and bars that can be seen", () => {
  expect([0, 59, 60, 3600, 200_000].map((s) => lastsText(s * SECOND))).toEqual([
    "1 second",
    "59 seconds",
    "1 minute",
    "1 hour",
    "2 days",
  ]);
  expect(historyBars([0, 1, 1200])).toEqual([0, 6, 100]);
  expect([99_999, 1_234_567].map(shortCount)).toEqual(["99,999", "1.2M"]);
  // Two jobs are not a full bar.
  expect(historyBars([2])[0]).toBeLessThan(20);
});

it("puts what matters before a long error, and ends no sentence twice", () => {
  const error = `${"duplicate key ".repeat(60)}exists.`;
  const more = { tries: [{ ...failedTry, error }], nextAt: T + 42 * SECOND };
  expect(jobText(job("1", { ...more, state: "retrying" }), T)).toMatch(
    /^Try 2 in 42s\. duplicate key/,
  );
  expect(jobText(job("1", { ...more, state: "failed" }), T)).toMatch(
    /^Not tried again\. duplicate key .*…$/,
  );
  const tries = [{ ...failedTry, error: "refused." }];
  const { text } = jobHeading(job("1", { state: "failed", tries }), T, null);
  expect(text).toBe("refused. It was not tried again.");
});

it("says an error once, and not for every try", () => {
  const tries = ["refused", "refused", "gone"].map((error) => ({
    ...failedTry,
    error,
  }));
  const { rows } = tryRows(job("1", { state: "failed", tries }), T, 10);
  expect(rows.map(({ note }) => note)).toEqual([
    "refused, on a worker",
    "The same error, on a worker",
    "gone, on a worker",
  ]);
});

it("knows a queue that nobody works on from one that falls behind", () => {
  const says = (more: Partial<JobQueue>) => queueText(queue(more), T).text;
  expect(says({})).toBe("Falls behind");
  expect(says({ history: [100, 100] })).toBe("Does not catch up");
  expect(says({ running: 0 })).toBe("Nobody works on it");
  expect(says({ paused: { at: T - 12 * MINUTE, by: "Li" } })).toBe(
    "Paused 12 minutes ago by Li",
  );
  expect(oldestText(queue({ oldestAt: 0 }), T)).toBe("not known");
  expect(oldestText(queue({ oldestAt: null, waiting: 0 }), T)).toBe("none");
});

it("does not take a missing time for 1970", () => {
  const each = job("1", { state: "waiting", tries: [], addedAt: 0 });
  expect(jobText(each, T)).toBe("Waits for its turn");
  const facts = jobFacts(each, T, true);
  expect(facts.find(({ name }) => name === "added")!.value).toBe("not known");
  expect(facts.slice(0, 2).map(({ value }) => value)).toEqual([
    "send-receipt",
    "1",
  ]);
});

it("says when a schedule is late, and the year of an old run", () => {
  const YEAR = 365 * 24 * 60 * MINUTE;
  const report = (nextAt: number, missed: number) => ({
    id: "1",
    name: "report",
    every: "Every year",
    nextAt,
    runs: Array.from({ length: 10 }, (_, index) => ({
      at: T - (9 - index) * YEAR,
      state: index === 9 - missed ? ("missed" as const) : ("done" as const),
    })),
  });
  expect(nextText(report(T - 40 * MINUTE, 0), T)).toBe("40m 00s late");
  expect(nextText(report(T - SECOND, 0), T)).toBe("now");
  expect(isOverdue(report(T + 1, 0), T)).toBe(false);
  const year = new Date(T - 2 * YEAR).getFullYear();
  expect(scheduleText(report(T, 2), true).text).toContain(` ${year}, `);
  expect(scheduleText(report(T, 0), true).text).not.toMatch(/ 20\d\d,/);
  // Seven runs later it is no news.
  expect(missedRun(report(T, 7))).toBeNull();
});

it("cuts a long name in the middle, and leaves other scripts whole", () => {
  expect(nameParts("transactional-email:high-priority")).toEqual([
    "transactional-email",
    ":high-priority",
  ]);
  expect(nameParts("Benachrichtigungseinstellungen")[1]).toBe("stellungen");
  expect(nameParts("receipts")).toEqual(["receipts", ""]);
  const arabic = "إعادة نشر خدمة الدفع إلى الإصدار السابق";
  expect(nameParts(arabic)).toEqual([arabic, ""]);
});

it("says that a try worked only when the job is done", () => {
  const ended = { startedAt: T - 9000, endedAt: T - 8000 };
  const titles = (state: Job["state"], count = 1) =>
    tryRows(job("1", { state, tries: Array(count).fill(ended) }), T, 10)
      .rows.map(({ title }) => title)
      .filter(Boolean);
  expect(titles("done")).toEqual(["Worked"]);
  expect(titles("stopped")).toEqual(["Stopped"]);
  // Somebody stopped it, and then ran it again.
  expect(titles("waiting")).toEqual(["Stopped"]);
  expect(titles("done", 2)).toEqual(["Stopped", "Worked"]);
  // The server did not say why.
  expect(titles("failed")).toEqual(["Did not work"]);
  expect(jobText(job("1", { progress: 0.29 }), T)).toContain("29% done");
});

it("quotes the failure that was last, and not the largest group", () => {
  const group = (reason: string, count: number, lastAt: number) => ({
    reason,
    count,
    firstAt: T - MINUTE,
    lastAt,
  });
  const failures = [
    group("many", 9, T - 30 * SECOND),
    group("newest", 1, T - SECOND),
  ];
  const { text } = jobsHeadline(
    { queues: [queue()], jobs: [], failures, stepMs: 5000 },
    T,
  );
  expect(text).toContain("says: newest.");
  const silent = jobsHeadline(
    { queues: [queue()], jobs: [], failures: [group("", 1, T)], stepMs: 5000 },
    T,
  );
  expect(silent.text).not.toContain("says");
});

it("holds the order only for an open job that the list shows", () => {
  const open = job("open");
  const other = job("other");
  const latest = (list: string[]) => ({
    list,
    state: null,
    search: "",
    queue: null,
    reason: null,
  });
  const at = { ...NOT_READING, held: latest(["open"]) };
  const heldFor = (list: string[], jobs: Job[]) =>
    readJobs(at, latest(list), jobs, "open").held?.list ?? null;
  expect(heldFor(["other", "open"], [open, other])).toEqual(["open"]);
  // It is gone from the feed.
  expect(heldFor(["other"], [other])).toBeNull();
  // A state hides it, which is another list.
  const hidden = { ...latest(["other"]), state: "failed" as const };
  expect(readJobs(at, hidden, [open, other], "open").held).toBeNull();
  // An empty list lets go of the order, and not of the pointer.
  const over = { ...NOT_READING, pointer: true };
  expect(readJobs(over, latest([]), [], null)).toBe(over);
});

it("lets the answer of a server search in, and then holds it", () => {
  const latest = (search: string, ...list: string[]) => ({
    list,
    state: null,
    search,
    queue: null,
    reason: null,
  });
  let reading: Reading<HeldJobs> = {
    ...NOT_READING,
    pointer: true,
    held: latest("", "1", "2"),
  };
  const read = (next: HeldJobs) => {
    reading = readJobs(reading, next, [], null);
    // Nothing is drawn again when nothing changed.
    expect(readJobs(reading, next, [], null)).toBe(reading);
    return reading.held!.list;
  };
  expect(read(latest("mail", "1", "2"))).toEqual(["1", "2"]);
  expect(read(latest("mail", "8", "9"))).toEqual(["8", "9"]);
  expect(read(latest("mail", "10", "8", "9"))).toEqual(["8", "9"]);
  // A search in the browser has its answer at once.
  expect(read(latest("8", "8"))).toEqual(["8"]);
  expect(read(latest("8", "11", "8"))).toEqual(["8"]);
});

it("shows all of a reason to somebody who asks for it", () => {
  const reason = "x".repeat(12_000);
  expect(reasonText({ reason })).toContain("and 2,000 more characters");
  expect(reasonText({ reason }, true)).toBe(reason);
});

it("keeps the open job, and counts a repeated one once", () => {
  const again = job("again");
  expect(findJobs([again, job("2")], "", null, "refused", "again")).toEqual([
    again,
  ]);
  const failed = job("1", { state: "failed", tries: [failedTry] });
  expect(groupFailures([failed, failed])[0]!.count).toBe(1);
  // The newer one does not fit, so the older one does not show up for it.
  const newer = job("1", { state: "done" });
  expect(findJobs([failed, newer], "", null, "refused")).toEqual([]);
  const lost = job("1", { state: "stalled", tries: [lostTry] });
  expect(
    jobsHeadline(
      { queues: [], jobs: [lost, lost], failures: [], stepMs: 5000 },
      T,
    ).text,
  ).toMatch(/^1 job stalled/);
  const nobody = queue({ running: 0, history: [130, 120, 110, 100] });
  expect(
    jobsHeadline({ queues: [nobody], jobs: [], failures: [], stepMs: 5000 }, T),
  ).toMatchObject({
    title: "receipts is 6 minutes behind",
    text: "100 jobs wait, and nobody works on them.",
  });
});

it("tells runs of the same time apart", () => {
  const runs = [T, T, T + 1].map((at) => ({ at, state: "done" as const }));
  expect(new Set(runs.map((_, index) => runKey(runs, index))).size).toBe(3);
});
