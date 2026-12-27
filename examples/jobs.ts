import {
  sortJobs,
  type FailedGroup,
  type Job,
  type JobQueue,
  type Schedule,
} from "../registry/core/jobs";
import { firstShop, snapshotOf } from "../registry/core/jobs-example";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const first = snapshotOf(firstShop);
export const NOW = first.now;

export const QUEUES = first.queues as JobQueue[];
export const CALM_QUEUES: JobQueue[] = QUEUES.map((queue, index) => ({
  ...queue,
  waiting: index % 2,
  oldestAt: index % 2 ? NOW - 2 * SECOND : null,
  running: index % 3,
  failed: 0,
  paused: null,
  history: queue.history.map((_, at) => (at * (index + 3)) % 5),
}));

/** A few of each state, so the code under an example stays short. */
const some = (state: Job["state"], count: number) =>
  sortJobs(first.jobs, state).slice(0, count);
const image = some("running", 40).find(({ queue }) => queue === "images")!;
const LOST_AT = NOW - 6 * SECOND;
export const STALLED: Job = {
  ...image,
  id: "job_10594",
  state: "stalled",
  nextAt: LOST_AT + 20 * SECOND,
  tries: [
    {
      startedAt: LOST_AT - 4 * SECOND,
      endedAt: LOST_AT,
      worker: "worker-2",
      lost: true,
    },
  ],
};
export const RETRYING: Job = {
  ...some("failed", 60).find(({ tries }) => tries.length === 4)!,
  id: "job_9301",
  state: "retrying",
  addedAt: NOW - 70 * SECOND,
  nextAt: NOW + 42 * SECOND,
  tries: [
    { from: 69, took: 9.4, worker: "worker-3" },
    { from: 49, took: 9.1, worker: "worker-1" },
  ].map(({ from, took, worker }) => ({
    startedAt: NOW - from * SECOND,
    endedAt: NOW - (from - took) * SECOND,
    worker,
    error: "The mail server refused it",
  })),
};
export const WAITING = some("waiting", 99).find(
  ({ queue }) => queue === "receipts",
)!;
export const FAILED = some("failed", 60).find(
  ({ tries }) => tries.length === 4,
)!;
export const TWICE: Job = {
  ...STALLED,
  id: "job_10480",
  state: "done",
  addedAt: NOW - 41_000,
  tries: [
    { ...STALLED.tries[0]!, startedAt: NOW - 40_000, endedAt: NOW - 34_000 },
    { startedAt: NOW - 14_000, endedAt: NOW - 4000, worker: "worker-1" },
  ],
};
export const JOBS: Job[] = [
  STALLED,
  image,
  RETRYING,
  TWICE,
  ...some("failed", 3),
  ...some("done", 3),
  ...some("waiting", 2),
];

export const GROUPS: FailedGroup[] = [
  {
    reason: "The mail server refused it",
    count: 38,
    firstAt: NOW - 3 * MINUTE,
    lastAt: NOW - 4 * SECOND,
  },
  {
    reason: "This order does not exist",
    count: 4,
    firstAt: NOW - 26 * MINUTE,
    lastAt: NOW - 17 * MINUTE,
    hopeless: true,
  },
];
export const AFTER: FailedGroup[] = [
  {
    ...GROUPS[0]!,
    count: 3,
    firstAt: NOW - 8 * MINUTE,
    lastAt: NOW - 5 * MINUTE,
    rerun: { total: 38, worked: 31, failed: 3 },
  },
];
export const SCHEDULES = first.schedules as Schedule[];
