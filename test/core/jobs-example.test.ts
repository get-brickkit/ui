import { expect, it } from "vitest";
import { jobsHeadline, type Job } from "~registry/core/jobs";
import {
  advanceShop,
  answer,
  firstShop,
  HISTORY_MS,
  moveShop,
  NO_ORDER,
  REFUSED,
  snapshotOf,
  type Shop,
} from "~registry/core/jobs-example";

const SECOND = 1000;
const at = (seconds: number, from: Shop = firstShop) =>
  advanceShop(from, firstShop.now + seconds * SECOND);
const title = (shop: Shop) => {
  const snapshot = snapshotOf(shop);
  return jobsHeadline({ ...snapshot, stepMs: HISTORY_MS }, shop.now).title;
};
const group = (shop: Shop, reason: string) =>
  snapshotOf(shop).failures.find((each) => each.reason === reason);

it("is behind, catches up, and loses a worker for a while", () => {
  expect(title(firstShop)).toBe("receipts is 6 minutes behind");
  const later = at(120);
  expect(title(later)).toBe("receipts is catching up");
  const well = at(340, later);
  expect(title(well)).toBe("search-index is paused");
  const lost = at(362, well);
  expect(title(lost)).toBe("worker-2 stopped answering");
  const taken = at(390, lost);
  expect(title(taken)).toBe("search-index is paused");
  const twice = snapshotOf(taken).jobs.filter(({ tries }) =>
    tries.some((each) => each.lost),
  );
  expect(twice.length).toBeGreaterThan(0);
  expect(twice.every(({ tries }) => tries.length > 1)).toBe(true);
});

it("has every job once, never two tries at a time, and nothing from later", () => {
  let shop = firstShop;
  for (const seconds of [0, 5, 60, 100, 250, 361, 385, 600]) {
    shop = at(seconds, shop);
    const { jobs, queues, now } = snapshotOf(shop);
    expect(new Set(jobs.map(({ id }) => id)).size).toBe(jobs.length);
    for (const { size, running } of queues) {
      expect(running).toBeLessThanOrEqual(size!);
    }
    for (const { tries, state } of jobs) {
      tries.forEach((each, index) => {
        expect(each.startedAt).toBeLessThanOrEqual(now);
        if (index === tries.length - 1) return;
        expect(each.endedAt).not.toBeNull();
        expect(tries[index + 1]!.startedAt).toBeGreaterThanOrEqual(
          each.endedAt!,
        );
      });
      if (state === "running") expect(tries.at(-1)!.endedAt).toBeNull();
    }
  }
});

it("runs a group again, and counts how it went", () => {
  const down = answer(firstShop, { type: "failed", reason: REFUSED });
  const { total } = group(down, REFUSED)!.rerun!;
  expect(total).toBeGreaterThanOrEqual(38);
  expect(group(at(80, down), REFUSED)!.rerun!.failed).toBeGreaterThan(0);

  const back = at(120);
  const count = group(back, REFUSED)!.count;
  const after = at(200, answer(back, { type: "failed", reason: REFUSED }));
  expect(group(after, REFUSED)!.rerun).toEqual({
    total: count,
    worked: count,
    failed: 0,
  });
  const gone = at(140, answer(back, { type: "failed", reason: NO_ORDER }));
  expect(group(gone, NO_ORDER)).toMatchObject({
    count: 4,
    rerun: { total: 4, worked: 0, failed: 4 },
  });
});

it("answers a request that came twice only once", () => {
  const isRetrying = ({ state }: Job) => state === "retrying";
  const job = snapshotOf(firstShop).jobs.find(isRetrying)!;
  const now = { type: "job", id: job.id, action: "now" } as const;
  const once = at(1, answer(firstShop, now));
  const twice = at(1, answer(answer(firstShop, now), now));
  const triesIn = (shop: Shop) =>
    snapshotOf(shop).jobs.find(({ id }) => id === job.id)!.tries.length;
  expect(triesIn(twice)).toBe(triesIn(once));

  const stop = { type: "job", id: job.id, action: "stop" } as const;
  const stopped = answer(answer(firstShop, stop), stop);
  const found = snapshotOf(stopped).jobs.filter(({ id }) => id === job.id);
  expect(found.map(({ state }) => state)).toEqual(["stopped"]);
});

it("pauses a queue, and makes up for a run that never started", () => {
  const paused = answer(firstShop, {
    type: "queue",
    name: "images",
    paused: true,
  });
  const images = (shop: Shop) => snapshotOf(shop).queues[1]!;
  expect(images(at(60, paused)).running).toBe(0);
  const report = (shop: Shop) => snapshotOf(shop).schedules[0]!.runs;
  const missed = report(firstShop).find(({ state }) => state === "missed")!;
  const asked = answer(firstShop, {
    type: "schedule",
    id: "nightly-report",
    missedAt: missed.at,
  });
  const stateIn = (shop: Shop) =>
    report(shop).find((each) => each.at === missed.at)!.state;
  expect(stateIn(asked)).toBe("running");
  expect(stateIn(at(3, asked))).toBe("done");
});

it("is the same picture at another time", () => {
  const moved = moveShop(firstShop, firstShop.now + 1e10);
  expect(title(moved)).toBe(title(firstShop));
  expect(snapshotOf(moved).counts).toEqual(snapshotOf(firstShop).counts);
});

it("knows the oldest job after a rerun, and counts a stopped one out", () => {
  const oldest = (shop: Shop) => snapshotOf(shop).queues[0]!.oldestAt;
  const again = answer(firstShop, { type: "failed", reason: REFUSED });
  expect(oldest(again)).toBe(oldest(firstShop));
  const { jobs } = snapshotOf(again);
  const first = jobs.find(({ state }) => state === "waiting")!;
  const stopped = answer(again, { type: "job", id: first.id, action: "stop" });
  expect(group(stopped, REFUSED)!.rerun!.total).toBe(
    group(again, REFUSED)!.rerun!.total - 1,
  );
});

it("counts the jobs of each queue, also those that are not loaded", () => {
  const { queues, counts, queueCounts } = snapshotOf(firstShop);
  for (const { name, waiting, failed } of queues) {
    expect(queueCounts[name]).toMatchObject({ waiting, failed });
  }
  const done = Object.values(queueCounts).map((each) => each.done);
  expect(done.reduce((a, b) => a + b)).toBe(counts.done);
});

it("counts on when a group runs again before the first rerun is over", () => {
  const request = { type: "failed", reason: REFUSED } as const;
  const once = at(30, answer(firstShop, request));
  const was = group(once, REFUSED)!;
  const { total, worked, failed } = was.rerun!;
  expect(failed).toBeGreaterThan(0);
  const twice = answer(once, request);
  expect(group(twice, REFUSED)!.rerun!.total).toBe(
    total - worked - failed + was.count,
  );
});

it("does not take a stalled job over in a queue that is paused", () => {
  const lost = at(361);
  const paused = answer(lost, { type: "queue", name: "images", paused: true });
  const stalled = (shop: Shop) => snapshotOf(shop).counts.stalled;
  expect(stalled(lost)).toBeGreaterThan(0);
  expect(stalled(at(400, paused))).toBe(stalled(lost));
});

it("remembers a run that was made up for, also after a long sleep", () => {
  const states = (shop: Shop) =>
    snapshotOf(shop).schedules[0]!.runs.map(({ state }) => state);
  const missed = snapshotOf(firstShop).schedules[0]!.runs.find(
    ({ state }) => state === "missed",
  )!;
  const made = answer(firstShop, {
    type: "schedule",
    id: "nightly-report",
    missedAt: missed.at,
  });
  const later = moveShop(at(5, made), firstShop.now + 40 * 3_600_000);
  expect(states(later)).not.toContain("missed");
});

it("keeps a stopped job, and forgets a rerun that has no job left", () => {
  const running = firstShop.active.find(({ job }) => job.state === "running")!;
  const { id } = running.job;
  const stop = { type: "job", id, action: "stop" } as const;
  const later = at(300, answer(firstShop, stop));
  expect(snapshotOf(later).jobs.find((job) => job.id === id)?.state).toBe(
    "stopped",
  );
  const rerun = { id: "1", total: 1, worked: 0, failed: 0 };
  const only: Shop = {
    ...firstShop,
    active: [{ ...running, rerun: "1" }],
    reruns: { gone: rerun },
  };
  expect(answer(only, stop).reruns).toEqual({});
});

it("gives a stopped job that runs again the rest of its tries", () => {
  const retrying = firstShop.active.find(
    ({ job }) => job.state === "retrying" && job.tries.length === 1,
  )!;
  const { id } = retrying.job;
  const ask = (shop: Shop, action: "stop" | "again") =>
    answer(shop, { type: "job", id, action });
  const later = at(25, ask(ask(firstShop, "stop"), "again"));
  const job = snapshotOf(later).jobs.find((each) => each.id === id)!;
  expect(job.tries).toHaveLength(2);
  expect(job.state).toBe("retrying");
});
