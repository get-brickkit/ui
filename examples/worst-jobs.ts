import {
  JOB_STATES,
  type FailedGroup,
  type Job,
  type JobQueue,
  type Schedule,
  type ScheduledRun,
} from "../registry/core/jobs";

const T = 1_766_400_000_000;
const DAY = 86_400_000;
const LONG = "a-very-long-name-without-any-place-to-break-it-".repeat(5);
const EVIL = '<img src=x onerror="alert(1)">\u202e\u200b';
const NAMES = [LONG, EVIL, "", "إعادة نشر خدمة الدفع", "x"];

const awkward: Job[] = JOB_STATES.flatMap((state, at) =>
  NAMES.map((name, index): Job => ({
    id: `${at} ${index} ${name}`,
    name,
    queue: name,
    state,
    addedAt: T - 400 * DAY,
    maxTries: 1,
    progress: 7,
    // Some have a next try in the past, and some have none.
    ...(index % 2 ? { nextAt: T - DAY } : {}),
    // A server can leave the tries out, whatever the state.
    tries:
      index === 4
        ? []
        : [
            {
              startedAt: T - 300 * DAY,
              endedAt: index === 3 ? null : T - 301 * DAY,
              worker: name,
              error: name,
              lost: index === 1,
            },
          ],
    data: { [LONG]: LONG, "": "", deep: { list: [1, null, EVIL] } },
  })),
);
const tries = (count: number): Job => ({
  ...awkward[0]!,
  name: "sync",
  state: "failed",
  tries: Array.from({ length: count }, (_, index) => ({
    startedAt: T - (count - index) * 60_000,
    endedAt: T - (count - index) * 60_000 + 1000,
    error: index % 3 ? "It broke" : LONG,
    worker: `worker-${index}`,
  })),
});
const many: Job[] = Array.from({ length: 10_000 }, (_, index) => ({
  id: `job_${index}`,
  name: "send-receipt",
  queue: "receipts",
  state: JOB_STATES[index % JOB_STATES.length]!,
  addedAt: T - index * 1000,
  tries: [{ startedAt: T - index * 1000, endedAt: T, worker: "worker-1" }],
}));

const queue = (name: string, more: Partial<JobQueue> = {}): JobQueue => ({
  name,
  waiting: 12_345_678_901,
  oldestAt: T - 400 * DAY,
  running: 1_000_000,
  size: 1_000_000,
  failed: 987_654_321,
  paused: null,
  history: Array.from({ length: 300 }, (_, index) => index * 1e9),
  ...more,
});
const runs = (count: number): ScheduledRun[] =>
  Array.from({ length: count }, (_, index) => ({
    at: T - (count - index) * DAY,
    state: (["failed", "missed", "skipped", "running", "done"] as const)[
      index % 5
    ]!,
    durationMs: 99_999_999,
    note: LONG,
  }));
const groups: FailedGroup[] = Array.from({ length: 200 }, (_, index) => ({
  reason: NAMES[index] ?? `Reason ${index}`,
  count: index === 0 ? 1_234_567 : index % 4,
  firstAt: T - 400 * DAY,
  lastAt: T - 1000,
  ...(index === 1 ? { rerun: { total: 5_000_000, worked: 0, failed: 9 } } : {}),
}));
const schedules: Schedule[] = NAMES.map((name, index) => ({
  id: String(index),
  name,
  every: name,
  nextAt: index === 1 ? null : index === 2 ? T - DAY : T + 400 * DAY,
  runs: runs([500, 1, 0, 4, 30][index]!),
}));

/** Jobs that no design has in mind: long, hostile and very many. */
export const WORST_JOBS: Record<string, Record<string, unknown>> = {
  "queue-overview": {
    "awkward text": {
      queues: [
        queue(LONG, { paused: { at: T - 400 * DAY, by: LONG } }),
        queue(EVIL, { history: [] }),
        queue("", { history: [1], oldestAt: null }),
      ],
      now: T,
    },
  },
  "job-list": {
    "10000 jobs": { jobs: many, now: T },
    "awkward text": { jobs: awkward, now: T, firstOpen: awkward[0]!.id },
  },
  "job-details": {
    "awkward text": { job: awkward[5], now: T },
    "no tries": { job: awkward[4], now: T },
    "5000 tries": { job: tries(5000), now: T },
  },
  "failed-jobs": { "200 reasons": { groups, now: T } },
  "job-schedule": { "awkward text": { schedules, now: T } },
};
