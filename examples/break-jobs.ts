/*
 * What real queues hold, for `test/browser/break.html`: class names from
 * Laravel, workers from Kubernetes, errors from Postgres, clocks that do not
 * agree. `worst-jobs.ts` has what is only hostile or far too much.
 */
import type {
  FailedGroup,
  Job,
  JobQueue,
  Schedule,
  ScheduledRun,
} from "../registry/core/jobs";
import {
  FAILED,
  GROUPS,
  JOBS,
  NOW,
  QUEUES,
  RETRYING,
  SCHEDULES,
  STALLED,
  WAITING,
} from "./jobs";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

const POD = "billing-worker-7d9f8b6c54-x2k9q.eu-central-1.compute.internal";
const EMAIL =
  "bartholomew.fitzgerald@northwind-industries-holdings.example.com";
const LARAVEL =
  "App\\Jobs\\Billing\\ProcessStripeWebhookForSubscriptionInvoicePaymentFailed";
const POSTGRES =
  'duplicate key value violates unique constraint "invoices_organization_id_invoice_number_key"\nDETAIL:  Key (organization_id, invoice_number)=(9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f, INV-2026-0001284) already exists.';
const NODE = "Error: connect ETIMEDOUT 10.42.113.207:5432.";
const URL_ =
  "https://example.com/workspaces/acme/projects/q3-launch/docs/9f8e7d6c5b4a?tab=comments&filter=unresolved";
const flat = (count: number, at: (index: number) => number) =>
  Array.from({ length: count }, (_, index) => at(index));

const queues: JobQueue[] = [
  {
    name: "transactional-email:high-priority",
    waiting: 1_284_902,
    oldestAt: NOW - 12 * DAY,
    // A new version starts before the old one is gone.
    running: 312,
    size: 256,
    failed: 48_213,
    paused: null,
    history: flat(60, (index) => 1_100_000 + index * 3100),
  },
  {
    name: "Benachrichtigungseinstellungen",
    waiting: 1,
    oldestAt: NOW - 31 * SECOND,
    running: 1,
    size: 1,
    failed: 1,
    paused: { at: NOW - 12 * DAY, by: EMAIL },
    history: flat(60, () => 1),
  },
  {
    // The clock of the server is ahead.
    name: "q",
    waiting: 3,
    oldestAt: NOW + 4 * SECOND,
    running: 0,
    failed: 0,
    paused: null,
    history: flat(60, (index) => (index === 31 ? 40_000 : index % 3)),
  },
  {
    // Nothing takes from it, and nobody paused it.
    name: "legacy-imports",
    waiting: 84,
    oldestAt: NOW - 3 * 365 * DAY,
    running: 0,
    size: 0,
    failed: 0,
    paused: null,
    history: flat(60, () => 84),
  },
];

const done = (from: number, took: number) => ({
  startedAt: NOW - from,
  endedAt: NOW - from + took,
});
const jobs: Job[] = [
  {
    id: "9f8e7d6c-5b4a-4c3d-8e2f-1a0b9c8d7e6f",
    name: LARAVEL,
    queue: "transactional-email:high-priority",
    state: "retrying",
    addedAt: NOW - 4 * HOUR,
    maxTries: 25,
    nextAt: NOW + 3 * HOUR + 12 * MINUTE,
    tries: flat(17, (index) => index).map((index) => ({
      startedAt: NOW - 4 * HOUR + (2 ** (index / 1.35) - 1) * SECOND,
      endedAt: NOW - 4 * HOUR + (2 ** (index / 1.35) - 0.7) * SECOND,
      worker: POD,
      error: POSTGRES,
    })),
    data: {
      invoice: "INV-2026-0001284",
      callback_url: URL_,
      recipients: [EMAIL, "a@b.test"],
      dry_run: false,
      note: null,
    },
  },
  {
    id: "7",
    name: "sync",
    queue: "q",
    state: "retrying",
    addedAt: NOW - 20 * SECOND,
    nextAt: NOW + 9 * SECOND,
    tries: [{ ...done(12_000, 3000), error: NODE, worker: "w1" }],
  },
  {
    id: "nightly-warehouse-export/2026-12-25T00:00:00Z",
    name: "warehouse.export",
    queue: "legacy-imports",
    state: "running",
    addedAt: NOW - 3 * DAY,
    progress: 1,
    tries: [{ startedAt: NOW - 3 * DAY, endedAt: null, worker: POD }],
    data: { rows: 184_230_118 },
  },
  {
    // The clock of the worker is ahead.
    id: "1284902",
    name: "Đồng bộ dữ liệu khách hàng",
    queue: "q",
    state: "running",
    addedAt: NOW + 2 * SECOND,
    tries: [{ startedAt: NOW + 3 * SECOND, endedAt: null, worker: "w1" }],
  },
  {
    id: "1284901",
    name: "send-receipt",
    queue: "q",
    state: "stalled",
    addedAt: NOW - MINUTE,
    nextAt: NOW + 12 * SECOND,
    tries: [{ ...done(50_000, 9000), worker: POD, lost: true }],
  },
  {
    id: "1284900",
    name: "send-receipt",
    queue: "q",
    state: "done",
    addedAt: NOW - MINUTE,
    tries: [done(55_000, 0)],
  },
  {
    id: "1284899",
    name: "send-receipt",
    queue: "q",
    state: "done",
    addedAt: NOW - DAY,
    tries: [done(9 * HOUR, 7 * HOUR + 14 * MINUTE)],
  },
  {
    id: "1284898",
    name: LARAVEL,
    queue: "transactional-email:high-priority",
    state: "failed",
    addedAt: NOW - DAY,
    tries: [{ ...done(20 * HOUR, 40), worker: POD, error: POSTGRES }],
  },
  {
    // Stopped before it ran.
    id: "1284897",
    name: "send-receipt",
    queue: "q",
    state: "stopped",
    addedAt: NOW - DAY,
    tries: [],
  },
  {
    id: "1284896",
    name: "send-receipt",
    queue: "q",
    state: "waiting",
    // A server without a time writes zero.
    addedAt: 0,
    tries: [],
  },
];

const groups: FailedGroup[] = [
  {
    reason: POSTGRES,
    count: 48_213,
    firstAt: NOW - 12 * DAY,
    lastAt: NOW - 200,
  },
  { reason: NODE, count: 1, firstAt: NOW - 4000, lastAt: NOW - 4000 },
  {
    reason: `Undefined array key "customer_id" in ${LARAVEL.replaceAll("\\", "/")}.php:184`,
    count: 1,
    firstAt: NOW - 3 * 365 * DAY,
    lastAt: NOW - 3 * 365 * DAY,
    hopeless: true,
  },
  {
    reason: "timeout",
    count: 0,
    firstAt: NOW,
    lastAt: 0,
    rerun: { total: 1, worked: 1, failed: 0 },
  },
];

const runsOf = (
  every: number,
  count: number,
  state: (left: number) => ScheduledRun["state"],
): ScheduledRun[] =>
  flat(count, (index) => count - 1 - index).map((left) => ({
    at: NOW - left * every - 90 * SECOND,
    state: state(left),
    durationMs: 1234,
    ...(state(left) === "failed" ? { note: POSTGRES } : {}),
  }));
const schedules: Schedule[] = [
  {
    id: "1",
    name: "reports:generate-monthly-enterprise-usage-export",
    every: "*/15 8-18 * * 1-5 (Europe/Berlin)",
    nextAt: NOW + 11 * 30 * DAY,
    runs: runsOf(30 * DAY, 30, (left) => (left === 28 ? "missed" : "done")),
  },
  {
    id: "2",
    name: "App\\Console\\Commands\\PruneExpiredPersonalAccessTokens",
    every:
      "Every weekday at 08:00, 12:00 and 18:00 Europe/Berlin, except holidays",
    nextAt: NOW - 40 * MINUTE,
    runs: runsOf(8 * HOUR, 30, () => "failed"),
  },
  {
    id: "3",
    name: "gc",
    every: "* * * * *",
    nextAt: NOW + 20 * SECOND,
    runs: runsOf(MINUTE, 1, () => "running"),
  },
  {
    id: "5",
    name: "annual-tax-report",
    every: "On 23 December",
    nextAt: NOW + 365 * DAY,
    runs: runsOf(365 * DAY, 8, (left) => (left === 2 ? "missed" : "done")),
  },
  {
    id: "4",
    name: "new-one",
    every:
      "Every weekday at 08:00, 12:00 and 18:00 Europe/Berlin, except holidays",
    nextAt: NOW + DAY,
    runs: [],
  },
];

const many: Job[] = flat(1000, (index) => index).map((index) => ({
  ...JOBS[index % JOBS.length]!,
  id: `job_${20_000 + index}`,
}));

export type BreakData = {
  queues: JobQueue[];
  jobs: Job[];
  /** Opened one by one, under the list. */
  details: Job[];
  groups: FailedGroup[];
  schedules: Schedule[];
};
export const BREAK_NOW = NOW;
export const BREAK: Record<string, BreakData> = {
  Demo: {
    queues: QUEUES,
    jobs: JOBS,
    details: [RETRYING, STALLED, FAILED],
    groups: GROUPS,
    schedules: SCHEDULES,
  },
  "Worst case": { queues, jobs, details: jobs, groups, schedules },
  Empty: { queues: [], jobs: [], details: [], groups: [], schedules: [] },
  One: {
    queues: [queues[1]!],
    jobs: [WAITING, { ...FAILED, tries: FAILED.tries.slice(0, 1) }],
    details: [WAITING],
    groups: [groups[1]!],
    schedules: [schedules[2]!],
  },
  "1,000": {
    queues: flat(1000, (index) => index).map((index) => ({
      ...QUEUES[index % QUEUES.length]!,
      name: `tenant-${index}`,
    })),
    jobs: many,
    details: [],
    groups: flat(1000, (index) => index).map((index) => ({
      ...GROUPS[0]!,
      reason: `Order ${57_000 + index} does not exist`,
      count: 1,
    })),
    schedules: flat(1000, (index) => index).map((index) => ({
      ...SCHEDULES[index % SCHEDULES.length]!,
      id: String(index),
    })),
  },
};
