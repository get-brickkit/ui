/*
 * The queues of a small shop, until you put your own `jobsFeed` here. Its mail
 * server refuses everything for a while, comes back, and later a worker is lost.
 *
 * It is state in, state out. Its clock and its chance are part of the state, so
 * a server and a browser draw the same page, and a test can replay it.
 */
import {
  countJobs,
  groupFailures,
  type FailedGroup,
  type Job,
  type JobCounts,
  type JobQueue,
  type Schedule,
  type JobTry,
  type ScheduledRun,
} from "./jobs";
import type { JobsFeed, JobsRequest, JobsSnapshot } from "./jobs-feed";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** How often something happens, and how long one bar of the history is. */
const TICK = 500;
export const HISTORY_MS = 5 * SECOND;
const BARS = 60;
export const FIRST_JOBS_AT = 1_766_447_999_000;

/** What goes wrong, in time since somebody came. Then it begins again. */
const MAIL_BACK = 90 * SECOND;
const WORKER_LOST = 6 * MINUTE;
const WORKER_BACK = 8 * MINUTE;
const ROUND = 12 * MINUTE;

export const REFUSED = "The mail server refused it";
export const NO_ORDER = "This order does not exist";
const MAX_TRIES = 4;
const WAITS = [10 * SECOND, 30 * SECOND, 2 * MINUTE];
const TAKEOVER = 20 * SECOND;

type QueueName = "receipts" | "images" | "search-index" | "payouts";
const QUEUES: Record<QueueName, { size: number; job: string }> = {
  receipts: { size: 8, job: "send-receipt" },
  images: { size: 4, job: "resize-image" },
  "search-index": { size: 2, job: "index-product" },
  payouts: { size: 1, job: "pay-out" },
};
const NAMES = Object.keys(QUEUES) as QueueName[];

/** A job with what the shop knows about it. */
type Item = {
  job: Job;
  /** When the try that runs ends, and why it fails. */
  endsAt?: number;
  fails?: string;
  /** It cannot work, however often it runs. */
  broken?: boolean;
  /** Somebody ran it again, as part of this rerun. */
  rerun?: string;
};
type Rerun = NonNullable<FailedGroup["rerun"]> & { id: string };

export type Shop = {
  now: number;
  origin: number;
  seed: number;
  nextId: number;
  paused: Partial<Record<QueueName, { at: number; by?: string }>>;
  waiting: Record<QueueName, Item[]>;
  /** What runs, is stalled or is tried again later. */
  active: Item[];
  failed: Item[];
  /** The last ones that are over, newest first. */
  over: Item[];
  done: Record<QueueName, number>;
  history: Record<QueueName, number[]>;
  reruns: Record<string, Rerun>;
  /** Runs that somebody asked for, by schedule. */
  asked: Record<string, number[]>;
  /** Missed runs that somebody made up for, by how many runs before `origin`, and when. */
  madeUp: Record<string, number>;
};

const phaseOf = ({ origin }: Shop, at: number) => {
  const since = (at - origin) % ROUND;
  return {
    mailDown: since < MAIL_BACK,
    workerGone: since >= WORKER_LOST && since < WORKER_BACK,
    losesWorker: since >= WORKER_LOST && since < WORKER_LOST + TICK,
  };
};

/** Numbers from 0 up to 1, from the seed of a shop. */
function luckOf(seed: number) {
  let next = seed;
  const luck = () => {
    next = (next * 16807) % 2147483647;
    return next / 2147483647;
  };
  return {
    luck,
    pick: <Item>(items: readonly Item[]): Item =>
      items[Math.floor(luck() * items.length)]!,
    between: (from: number, to: number) =>
      Math.round(from + luck() * (to - from)),
    seed: () => next,
  };
}
type Luck = ReturnType<typeof luckOf>;

const dataFor = (
  queue: QueueName,
  { pick, between }: Luck,
): NonNullable<Job["data"]> =>
  queue === "receipts"
    ? {
        order: `ord_${between(57_000, 58_400)}`,
        to: pick(["a***@example.com", "li***@example.com", "t***@example.org"]),
      }
    : queue === "images"
      ? {
          file: pick(["plate-24.jpg", "bowl.png", "linen-cloth.jpg"]),
          sizes: 3,
        }
      : queue === "payouts"
        ? { shop: "shop_12", amount: "1,240.00 EUR" }
        : { sku: pick(["PLT-024", "BWL-011", "CUP-007"]) };

const makeItem = (
  id: number,
  queue: QueueName,
  addedAt: number,
  chance: Luck,
): Item => ({
  job: {
    id: `job_${id}`,
    name: QUEUES[queue].job,
    queue,
    state: "waiting",
    addedAt,
    tries: [],
    maxTries: MAX_TRIES,
    data: dataFor(queue, chance),
  },
});

const workersAt = (shop: Shop, at: number) =>
  phaseOf(shop, at).workerGone
    ? ["worker-1", "worker-3"]
    : ["worker-1", "worker-2", "worker-3"];

function start(shop: Shop, item: Item, at: number, chance: Luck): Item {
  const { between, pick } = chance;
  const queue = item.job.queue as QueueName;
  const refused = queue === "receipts" && phaseOf(shop, at).mailDown;
  const takes = item.broken
    ? 120
    : refused
      ? between(8000, 11_000)
      : queue === "images"
        ? between(7000, 16_000)
        : between(200, 600);
  const fails = item.broken ? NO_ORDER : refused ? REFUSED : undefined;
  const { nextAt: _, progress: __, ...job } = item.job;
  return {
    ...item,
    endsAt: at + takes,
    ...(fails ? { fails } : { fails: undefined }),
    job: {
      ...job,
      state: "running",
      tries: [
        ...job.tries,
        { startedAt: at, endedAt: null, worker: pick(workersAt(shop, at)) },
      ],
    },
  } as Item;
}

const withLast = (job: Job, change: Partial<JobTry>): Job["tries"] => [
  ...job.tries.slice(0, -1),
  { ...job.tries.at(-1)!, ...change },
];

/** One tick later. Everything that changes is a new object. */
function tick(shop: Shop): Shop {
  const now = shop.now + TICK;
  const { mailDown, losesWorker } = phaseOf(shop, now);
  const chance = luckOf(shop.seed);
  const { luck } = chance;
  let { nextId } = shop;
  const done = { ...shop.done };
  const waiting = { ...shop.waiting };
  const reruns = { ...shop.reruns };
  const failed = [...shop.failed];
  const over = [...shop.over];

  const add = (queue: QueueName) => {
    waiting[queue] = [
      ...waiting[queue],
      makeItem(nextId++, queue, now, chance),
    ];
  };
  if (luck() < 0.95) add("receipts");
  if (mailDown && luck() < 0.5) add("receipts");
  if (luck() < 0.12) add("images");
  if (luck() < 0.05) add("search-index");
  if (luck() < 0.008) add("payouts");

  const settle = ({ rerun, job }: Item, worked: boolean) => {
    const reason = Object.keys(reruns).find(
      (each) => reruns[each]!.id === rerun,
    );
    if (reason === undefined || job.state !== "running") return;
    const was = reruns[reason]!;
    reruns[reason] = worked
      ? { ...was, worked: was.worked + 1 }
      : { ...was, failed: was.failed + 1 };
  };
  let toLose = losesWorker ? 3 : 0;
  let active = shop.active.flatMap((item): Item[] => {
    const { job, endsAt = 0, fails } = item;
    if (job.state === "stalled") {
      const isDue = now >= job.nextAt! && !shop.paused[job.queue as QueueName];
      return [isDue ? start(shop, item, now, chance) : item];
    }
    if (job.state !== "running") return [item];
    if (toLose > 0 && job.queue === "images") {
      toLose--;
      const tries = withLast(job, {
        worker: "worker-2",
        endedAt: now,
        lost: true,
      });
      return [
        {
          ...item,
          job: { ...job, state: "stalled", tries, nextAt: now + TAKEOVER },
        },
      ];
    }
    if (now < endsAt) {
      if (job.queue !== "images") return [item];
      const { startedAt } = job.tries.at(-1)!;
      const progress = (now - startedAt) / (endsAt - startedAt);
      return [{ ...item, job: { ...job, progress } }];
    }
    if (fails === undefined) {
      settle(item, true);
      done[job.queue as QueueName]++;
      const { progress: _, ...rest } = job;
      const tries = withLast(job, { endedAt: endsAt });
      over.unshift({ ...item, job: { ...rest, state: "done", tries } });
      return [];
    }
    const tries = withLast(job, { endedAt: endsAt, error: fails });
    if (item.broken || item.rerun || tries.length >= MAX_TRIES) {
      settle(item, false);
      failed.push({ ...item, job: { ...job, state: "failed", tries } });
      return [];
    }
    const nextAt = endsAt + WAITS[Math.min(tries.length, WAITS.length) - 1]!;
    return [{ ...item, job: { ...job, state: "retrying", tries, nextAt } }];
  });

  for (const queue of NAMES) {
    if (shop.paused[queue]) continue;
    let free =
      QUEUES[queue].size -
      active.filter(
        ({ job }) =>
          job.queue === queue &&
          (job.state === "running" || job.state === "stalled"),
      ).length;
    if (free <= 0) continue;
    active = active.map((item) => {
      const { job } = item;
      const isDue =
        job.queue === queue && job.state === "retrying" && job.nextAt! <= now;
      if (!isDue || free <= 0) return item;
      free--;
      return start(shop, item, now, chance);
    });
    const next = waiting[queue].slice(0, free);
    waiting[queue] = waiting[queue].slice(free);
    active.push(...next.map((item) => start(shop, item, now, chance)));
  }

  const isBar =
    Math.floor(now / HISTORY_MS) !== Math.floor(shop.now / HISTORY_MS);
  const history = isBar
    ? (Object.fromEntries(
        NAMES.map((queue) => [
          queue,
          [...shop.history[queue].slice(1), waiting[queue].length],
        ]),
      ) as Shop["history"])
    : shop.history;
  return {
    ...shop,
    now,
    nextId,
    done,
    seed: chance.seed(),
    waiting,
    active,
    failed,
    // A job that somebody stopped can run again, so it does not make room.
    over: over.filter(({ job }, at) => job.state === "stopped" || at < 60),
    reruns,
    history,
  };
}

/** The same shop, some time later. */
export function advanceShop(shop: Shop, now: number): Shop {
  let next = shop;
  while (next.now + TICK <= now) next = tick(next);
  return next;
}

/** Six minutes after the mail server began to refuse. */
function openShop(now: number): Shop {
  const chance = luckOf(5);
  const { pick, between } = chance;
  let nextId = 9001;
  const make = (queue: QueueName, ago: number) =>
    makeItem(nextId++, queue, now - ago, chance);
  /** A job that has been tried so often, for this reason. */
  const tried = (ago: number, count: number, error: string): Item => {
    const item = make("receipts", ago);
    const tries: JobTry[] = [];
    let at = now - ago + 800;
    for (let index = 0; index < count; index++) {
      const endedAt = at + (error === NO_ORDER ? 120 : between(8500, 10_500));
      const worker = `worker-${between(1, 3)}`;
      tries.push({ startedAt: at, endedAt, worker, error });
      at = endedAt + (WAITS[index] ?? 0);
    }
    const gaveUp = error === NO_ORDER || count >= MAX_TRIES;
    return {
      ...item,
      ...(error === NO_ORDER ? { broken: true } : {}),
      job: gaveUp
        ? { ...item.job, state: "failed", tries }
        : { ...item.job, state: "retrying", tries, nextAt: at },
    };
  };
  const list = <Each>(count: number, each: (index: number) => Each) =>
    Array.from({ length: count }, (_, index) => each(index));
  const failed = [
    ...list(4, (index) => tried((26 - index * 3) * MINUTE, 1, NO_ORDER)),
    ...list(38, (index) => tried((5.9 - index * 0.05) * MINUTE, 4, REFUSED)),
  ];
  const retrying = list(14, (index) => {
    const count = 1 + (index % 3);
    const ago = [15, 68, 208][count - 1]! * SECOND;
    return tried(ago - index * 700, count, REFUSED);
  });
  const over = list(30, (index): Item => {
    const item = make(
      pick(["images", "payouts", "search-index"] as const),
      (22 + index) * MINUTE,
    );
    const startedAt = item.job.addedAt + 400;
    const worker = `worker-${between(1, 3)}`;
    const endedAt = startedAt + between(400, 6000);
    return {
      ...item,
      job: {
        ...item.job,
        state: "done",
        tries: [{ startedAt, endedAt, worker }],
      },
    };
  });
  const waiting = {
    receipts: list(1190, (index) => make("receipts", 6 * MINUTE - index * 300)),
    images: list(7, (index) => make("images", (7 - index) * 900)),
    "search-index": list(318, (index) =>
      make("search-index", 20 * MINUTE - index * 3700),
    ),
    payouts: [],
  };
  return {
    now,
    origin: now,
    seed: chance.seed(),
    nextId,
    paused: { "search-index": { at: now - 20 * MINUTE, by: "Li" } },
    waiting,
    active: retrying,
    failed,
    over,
    done: { receipts: 12_940, images: 4102, "search-index": 1150, payouts: 12 },
    history: {
      receipts: list(BARS, (index) => 190 + index * 17),
      images: list(BARS, () => between(1, 7)),
      "search-index": list(BARS, (index) => 240 + Math.round(index * 1.3)),
      payouts: list(BARS, () => 0),
    },
    reruns: {},
    asked: {},
    madeUp: {},
  };
}

// The schedule follows from the time alone. Its times are those of UTC.

type Plan = {
  id: string;
  every: string;
  everyMs: number;
  /** How long after midnight. */
  at: number;
  usual: number;
  /** What was not as usual, by how many runs before somebody came. */
  odd: Record<number, Pick<ScheduledRun, "state" | "note">>;
};
const LATE_STOCK = {
  state: "failed",
  note: "The warehouse did not answer",
} as const;
const PLANS: readonly Plan[] = [
  {
    id: "nightly-report",
    every: "Every day at 02:00 UTC",
    everyMs: DAY,
    at: 2 * HOUR,
    usual: 41_000,
    odd: { 6: { state: "missed", note: "No worker was running" } },
  },
  {
    id: "sync-stock",
    every: "Every 5 minutes",
    everyMs: 5 * MINUTE,
    at: 0,
    usual: 1900,
    odd: {
      0: LATE_STOCK,
      1: LATE_STOCK,
      9: { state: "skipped" },
      10: { state: "skipped" },
    },
  },
  {
    id: "clean-sessions",
    every: "Every hour",
    everyMs: HOUR,
    at: 0,
    usual: 620,
    odd: {},
  },
];
const RUNS = 30;

const invoicesAt = (now: number, months: number) => {
  const day = new Date(now);
  const at = (more: number) =>
    Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + more, 1, 9);
  return at(months + (at(0) > now ? 0 : 1));
};

function schedulesOf({ now, origin, asked, madeUp }: Shop): Schedule[] {
  const withAsked = (id: string, runs: ScheduledRun[]) =>
    [
      ...runs,
      ...(asked[id] ?? []).map((at): ScheduledRun =>
        now - at < 2000
          ? { at, state: "running" }
          : { at, state: "done", durationMs: 1800, note: "You started it" },
      ),
    ]
      .toSorted((a, b) => a.at - b.at)
      .slice(-RUNS);
  const planned = PLANS.map(({ id, every, everyMs, at, usual, odd }) => {
    const numberAt = (time: number) => Math.floor((time - at) / everyMs);
    const last = numberAt(now);
    const runs = Array.from({ length: RUNS }, (_, index): ScheduledRun => {
      const number = last - (RUNS - 1 - index);
      const due = number * everyMs + at;
      const other = odd[numberAt(origin) - number];
      const repaired = madeUp[`${id} ${numberAt(origin) - number}`];
      if (repaired !== undefined && now - repaired >= 2000) {
        const note = "Started later, by you";
        return { at: due, state: "done", durationMs: 1800, note };
      }
      return repaired !== undefined
        ? { at: due, state: "running" }
        : other
          ? { at: due, ...other }
          : { at: due, state: "done", durationMs: usual + (number % 7) * 90 };
    });
    return {
      id,
      name: id,
      every,
      nextAt: (last + 1) * everyMs + at,
      runs: withAsked(id, runs),
    };
  });
  const id = "send-invoices";
  return [
    ...planned,
    {
      id,
      name: id,
      every: "On the 1st, at 09:00 UTC",
      nextAt: invoicesAt(now, 0),
      runs: withAsked(
        id,
        Array.from({ length: RUNS }, (_, index) => ({
          at: invoicesAt(now, index - RUNS),
          state: "done",
          durationMs: 64_000 + index * 300,
        })),
      ),
    },
  ];
}

/** So many of the jobs that wait are loaded. */
const LOADED = 30;
export function snapshotOf(shop: Shop): JobsSnapshot {
  const { now, waiting, active, failed, over, paused, reruns, done } = shop;
  const loaded = [
    ...active,
    ...failed,
    ...over,
    ...NAMES.flatMap((queue) => waiting[queue].slice(0, LOADED)),
  ].map(({ job }) => job);
  const countsOf = (names: readonly QueueName[]): JobCounts => {
    const sum = (of: (name: QueueName) => number) =>
      names.reduce((total, name) => total + of(name), 0);
    return {
      ...countJobs(
        loaded.filter(({ queue }) => names.includes(queue as QueueName)),
      ),
      done: sum((name) => done[name]),
      waiting: sum((name) => waiting[name].length),
    };
  };
  const groups = groupFailures(failed.map(({ job }) => job));
  for (const reason of Object.keys(reruns)) {
    if (groups.some((each) => each.reason === reason)) continue;
    groups.push({ reason, count: 0, firstAt: now, lastAt: 0 });
  }
  return {
    now,
    disconnectedAt: null,
    queues: NAMES.map((name): JobQueue => {
      const inQueue = ({ job }: Item) => job.queue === name;
      return {
        name,
        waiting: waiting[name].length,
        oldestAt: waiting[name].reduce<number | null>(
          (oldest, { job }) => Math.min(oldest ?? job.addedAt, job.addedAt),
          null,
        ),
        running: active.filter(
          (item) => inQueue(item) && item.job.state !== "retrying",
        ).length,
        size: QUEUES[name].size,
        failed: failed.filter(inQueue).length,
        paused: paused[name] ?? null,
        history: shop.history[name],
      };
    }),
    jobs: loaded,
    counts: countsOf(NAMES),
    queueCounts: Object.fromEntries(
      NAMES.map((name) => [name, countsOf([name])]),
    ),
    failures: groups.map((group): FailedGroup => {
      const rerun = reruns[group.reason];
      return {
        ...group,
        ...(group.reason === NO_ORDER ? { hopeless: true } : {}),
        ...(rerun
          ? {
              rerun: {
                total: rerun.total,
                worked: rerun.worked,
                failed: rerun.failed,
              },
            }
          : {}),
      };
    }),
    schedules: schedulesOf(shop),
  };
}

/** How many runs before somebody came a run was due. It stays the same when the shop moves in time. */
function runsBefore({ origin }: Shop, id: string, due: number): number {
  const { everyMs, at } = PLANS.find((plan) => plan.id === id)!;
  const numberAt = (time: number) => Math.floor((time - at) / everyMs);
  return numberAt(origin) - numberAt(due);
}

/** What the shop does when somebody asks for something. */
export function answer(shop: Shop, request: JobsRequest): Shop {
  const { now } = shop;
  if (request.type === "queue") {
    const { [request.name as QueueName]: _, ...others } = shop.paused;
    return {
      ...shop,
      paused: request.paused
        ? { ...others, [request.name]: { at: now, by: "you" } }
        : others,
    };
  }
  if (request.type === "schedule") {
    const { id, missedAt } = request;
    return missedAt === null
      ? {
          ...shop,
          asked: { ...shop.asked, [id]: [...(shop.asked[id] ?? []), now] },
        }
      : {
          ...shop,
          madeUp: {
            ...shop.madeUp,
            [`${id} ${runsBefore(shop, id, missedAt)}`]: now,
          },
        };
  }
  /** What runs again goes before the others that wait. */
  const again = (items: readonly Item[], rerun: string): Shop["waiting"] => {
    const waiting = { ...shop.waiting };
    for (const name of NAMES) {
      const own = items
        .filter(({ job }) => job.queue === name)
        .map((item): Item => {
          const job: Job = { ...item.job, state: "waiting", addedAt: now };
          return { ...item, rerun, job };
        });
      if (own.length > 0) waiting[name] = [...own, ...waiting[name]];
    }
    return waiting;
  };
  if (request.type === "failed") {
    const isMeant = ({ job }: Item) =>
      job.tries.at(-1)?.error === request.reason;
    const items = shop.failed.filter(isMeant);
    if (items.length === 0) return shop;
    // Jobs of the one before can still be on their way, and count on.
    const was = shop.reruns[request.reason];
    const left = was ? was.total - was.worked - was.failed : 0;
    const id = was && left > 0 ? was.id : `${request.reason} ${now}`;
    return {
      ...shop,
      failed: shop.failed.filter((item) => !isMeant(item)),
      waiting: again(items, id),
      reruns: {
        ...shop.reruns,
        [request.reason]: {
          id,
          total: items.length + left,
          worked: 0,
          failed: 0,
        },
      },
    };
  }
  const { id, action } = request;
  const isIt = ({ job }: Item) => job.id === id;
  const isOther = (item: Item) => !isIt(item);
  if (action === "now") {
    return {
      ...shop,
      active: shop.active.map((item) =>
        isIt(item) && item.job.state === "retrying"
          ? { ...item, job: { ...item.job, nextAt: now } }
          : item,
      ),
    };
  }
  if (action === "again") {
    const item =
      shop.failed.find(isIt) ??
      shop.over.find((each) => isIt(each) && each.job.state === "stopped");
    if (!item) return shop;
    return {
      ...shop,
      failed: shop.failed.filter(isOther),
      over: shop.over.filter(isOther),
      waiting: again([item], `${id} ${now}`),
    };
  }
  const item = [...shop.active, ...Object.values(shop.waiting).flat()].find(
    isIt,
  );
  if (!item || item.job.state === "stalled") return shop;
  const { nextAt: _, progress: __, ...job } = item.job;
  const stopped: Item = {
    ...item,
    job: {
      ...job,
      state: "stopped",
      tries:
        job.state === "running" ? withLast(job, { endedAt: now }) : job.tries,
    },
  };
  // A job that somebody stopped is not still to come.
  const reruns = Object.fromEntries(
    Object.entries(shop.reruns)
      .map(
        ([reason, rerun]) =>
          [
            reason,
            rerun.id === item.rerun
              ? { ...rerun, total: rerun.total - 1 }
              : rerun,
          ] as const,
      )
      .filter(([, { total }]) => total > 0),
  );
  return {
    ...shop,
    reruns,
    active: shop.active.filter(isOther),
    waiting: Object.fromEntries(
      NAMES.map((name) => [name, shop.waiting[name].filter(isOther)]),
    ) as Shop["waiting"],
    over: [stopped, ...shop.over],
  };
}

/** Moves the shop to the visitor's own time, without a change to the picture. */
export function moveShop(shop: Shop, now: number): Shop {
  const by = Math.floor((now - shop.now) / TICK) * TICK;
  const move = (item: Item): Item => ({
    ...item,
    ...(item.endsAt === undefined ? {} : { endsAt: item.endsAt + by }),
    job: {
      ...item.job,
      addedAt: item.job.addedAt + by,
      ...(item.job.nextAt === undefined
        ? {}
        : { nextAt: item.job.nextAt + by }),
      tries: item.job.tries.map((each) => ({
        ...each,
        startedAt: each.startedAt + by,
        endedAt: each.endedAt === null ? null : each.endedAt + by,
      })),
    },
  });
  const each = <Value, Next>(
    of: Record<string, Value>,
    change: (value: Value) => Next,
  ) =>
    Object.fromEntries(
      Object.entries(of).map(([name, value]) => [name, change(value)]),
    );
  return {
    ...shop,
    now: shop.now + by,
    origin: shop.origin + by,
    paused: each(shop.paused, (paused) => ({ ...paused, at: paused.at + by })),
    waiting: each(shop.waiting, (items) => items.map(move)) as Shop["waiting"],
    active: shop.active.map(move),
    failed: shop.failed.map(move),
    over: shop.over.map(move),
  };
}

/** The same for everybody. The images have begun already. */
export const firstShop: Shop = advanceShop(
  openShop(FIRST_JOBS_AT - 4 * SECOND),
  FIRST_JOBS_AT,
);
const first = snapshotOf(firstShop);

// The feed

/** After a longer sleep the shop goes on from where it was. */
const ASLEEP = MINUTE;
const ANSWERS_AFTER = 600;

let shop = firstShop;
let current = first;
let disconnectedAt: number | null = null;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

const tell = () => {
  // What comes in while there is no connection does not reach the page.
  current =
    disconnectedAt === null ? snapshotOf(shop) : { ...current, disconnectedAt };
  for (const each of listeners) each();
};
const move = () => {
  const now = Date.now();
  if (Math.abs(now - shop.now) > ASLEEP) shop = moveShop(shop, now);
  const next = advanceShop(shop, now);
  if (next === shop && current !== first) return;
  shop = next;
  if (disconnectedAt === null) tell();
};
/** The connection of the example goes when the one of the browser goes. */
const listen = () => {
  disconnectedAt = navigator.onLine ? null : (disconnectedAt ?? Date.now());
  tell();
};

export const jobsFeed: JobsFeed = {
  first,
  stepMs: HISTORY_MS,
  get: () => current,
  subscribe(listener) {
    listeners.add(listener);
    if (timer === undefined) {
      timer = setInterval(move, TICK);
      window.addEventListener("online", listen);
      window.addEventListener("offline", listen);
      // It can have changed while nobody listened.
      disconnectedAt = navigator.onLine ? null : (disconnectedAt ?? Date.now());
    }
    move();
    if (disconnectedAt !== current.disconnectedAt) tell();
    return () => {
      listeners.delete(listener);
      if (listeners.size > 0) return;
      clearInterval(timer);
      timer = undefined;
      window.removeEventListener("online", listen);
      window.removeEventListener("offline", listen);
    };
  },
  async ask(request) {
    await new Promise((done) => setTimeout(done, ANSWERS_AFTER));
    if (disconnectedAt !== null) {
      throw new Error("The connection was lost, so nobody knows if it worked.");
    }
    shop = answer(shop, request);
    tell();
  },
};
