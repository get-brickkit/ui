/*
 * What the logs screen shows until you give it your own: the lines of a small
 * shop, whose payments answer too slowly for a while and then recover.
 * Put your own `logFeed` here, under the same name.
 *
 * The lines are state in, state out. Their clock and their chance are part of
 * the state, so a server and a browser draw the same page, and a test can
 * replay it.
 */
import type { JsonValue } from "./format";
import type { LogFeed } from "./log-feed";
import type { LogLevel, LogLine } from "./logs";

const MINUTE = 60_000;
/** The first render, before anybody knows what time it is. */
export const FIRST_LINES_AT = 1_766_447_999_000;
/** Lines stay this long, so a window that is held keeps what it shows. */
const KEPT_MS = 60 * MINUTE;
const SHOWN_MS = 15 * MINUTE;
/** Payments break this long after `origin`, for this long, and again later. */
const BREAKS_FOR = 3 * MINUTE;
const BREAKS_EVERY = 12 * MINUTE;

export type ShopLog = {
  readonly now: number;
  /** When payments broke for the first time. */
  readonly origin: number;
  readonly nextAt: number;
  readonly nextId: number;
  readonly seed: number;
  /** Oldest first. */
  readonly lines: readonly LogLine[];
};

type Chance = {
  /** A whole number from `from` up to and with `to`. */
  readonly number: (from: number, to: number) => number;
  readonly pick: <Item>(items: readonly Item[]) => Item;
};
type Said = readonly [
  level: LogLevel,
  service: string,
  message: string,
  fields: { readonly [name: string]: JsonValue },
];

const order = ({ number }: Chance) => `ord_${number(58_000, 58_399)}`;
const user = ({ number }: Chance) => `usr_${number(100, 999)}`;
const PRODUCTS = ["plate", "bowl", "cup", "linen"];

/** What a shop says all day. The ones that come first come most. */
const CALM: ReadonlyArray<(chance: Chance) => Said> = [
  (chance) => [
    "info",
    "orders",
    "order placed",
    { order: order(chance), total: "36.00 EUR", ms: chance.number(180, 340) },
  ],
  (chance) => [
    "info",
    "catalog",
    "search answered",
    {
      q: chance.pick(PRODUCTS),
      hits: chance.number(0, 40),
      ms: chance.number(20, 90),
    },
  ],
  (chance) => [
    "info",
    "auth",
    "signed in",
    { user: user(chance), ms: chance.number(90, 140) },
  ],
  (chance) => [
    "debug",
    "worker",
    "picked up a job",
    { job: "send-receipt", waited: `${chance.number(1, 300)}ms` },
  ],
  (chance) => [
    "info",
    "worker",
    "receipt sent",
    { order: order(chance), to: "a***@example.com", ms: 210 },
  ],
  (chance) => [
    "debug",
    "catalog",
    "cache hit",
    { key: `products:${chance.pick(PRODUCTS)}` },
  ],
  (chance) => [
    "info",
    "payments",
    "payment captured",
    {
      order: order(chance),
      provider: "stripe",
      ms: chance.number(240, 360),
    },
  ],
];
const WORTH_A_LOOK: ReadonlyArray<(chance: Chance) => Said> = [
  (chance) => [
    "warn",
    "catalog",
    "stock is low",
    { sku: chance.pick(["PLT-024", "BWL-011"]), left: chance.number(1, 4) },
  ],
  (chance) => [
    "warn",
    "auth",
    "too many attempts, slowed down",
    { user: user(chance), attempts: 6 },
  ],
  (chance) => [
    "warn",
    "worker",
    "the queue is longer than usual",
    { waiting: chance.number(40, 120), queue: "receipts" },
  ],
];
const BROKEN: ReadonlyArray<(chance: Chance) => Said> = [
  (chance) => [
    "warn",
    "payments",
    "no answer from stripe, trying again",
    { order: order(chance), attempt: 2, ms: 1000 },
  ],
  (chance) => [
    "error",
    "orders",
    "payments took too long to answer",
    {
      order: order(chance),
      status: 500,
      ms: 1100,
      error: "PaymentTimeout",
    },
  ],
  (chance) => [
    "error",
    "payments",
    "gave up on stripe after 3 attempts",
    {
      order: order(chance),
      attempt: 3,
      ms: 3000,
      error: "UpstreamTimeout",
    },
  ],
];

/** The same shop, some time later. Nothing changes until it says something. */
export function advanceLog(log: ShopLog, now: number): ShopLog {
  if (now < log.nextAt) return log;
  let { nextId, seed } = log;
  const next = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const chance: Chance = {
    number: (from, to) => from + Math.floor(next() * (to - from + 1)),
    pick: (items) => items[Math.floor(next() * items.length)]!,
  };
  const lines = log.lines.filter(({ at }) => at >= now - KEPT_MS);
  const say = (at: number, [level, service, message, fields]: Said) => {
    const id = nextId++;
    const trace =
      (Math.imul(id + 1, 2654435761) >>> 0).toString(16).padStart(8, "0") +
      "baff6555";
    lines.push({
      id: `line_${id}`,
      at,
      level,
      service,
      message,
      fields: { ...fields, trace },
    });
  };
  // After a long pause, only what a chart can still show.
  let at = Math.max(log.nextAt, now - SHOWN_MS);
  for (; at <= now; at += 300 + next() * 900) {
    const moment = Math.round(at);
    const since = at - log.origin;
    if (since >= 0 && since % BREAKS_EVERY < BREAKS_FOR && next() < 0.62) {
      const what = chance.pick(BROKEN);
      const times = chance.number(1, 5);
      for (let index = 0; index < times; index++) {
        // Never in the future, or a list would show it before its time.
        say(Math.min(now, moment + index * 40), what(chance));
      }
    } else if (next() < 0.055) say(moment, chance.pick(WORTH_A_LOOK)(chance));
    else say(moment, chance.pick(CALM)(chance));
  }
  return { ...log, now, nextAt: at, nextId, seed, lines };
}

const before = FIRST_LINES_AT - SHOWN_MS;
/** Fifteen full minutes, the same for everybody. */
export const firstLog: ShopLog = advanceLog(
  {
    now: before,
    origin: FIRST_LINES_AT - 6.2 * MINUTE,
    nextAt: before,
    nextId: 0,
    seed: 7,
    lines: [],
  },
  FIRST_LINES_AT,
);

/** Moves the lines to the visitor's own time, by whole bars, so the picture stays the same. */
export function moveLogTo(log: ShopLog, now: number, step: number): ShopLog {
  const by = Math.floor((now - log.now) / step) * step;
  return {
    ...log,
    now: log.now + by,
    origin: log.origin + by,
    nextAt: log.nextAt + by,
    lines: log.lines.map((each) => ({ ...each, at: each.at + by })),
  };
}

// The feed

const EVERY_MS = 500;
/** As long as a bar on the screen. */
const STEP_MS = 15_000;

let current: ShopLog = firstLog;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();
const move = () => {
  const now = Date.now();
  const from =
    current === firstLog ? moveLogTo(firstLog, now, STEP_MS) : current;
  const next = advanceLog(from, now);
  if (next === current) return;
  current = next;
  for (const each of listeners) each();
};

export const logFeed: LogFeed = {
  first: firstLog,
  services: ["orders", "payments", "catalog", "auth", "worker"],
  get: () => current,
  subscribe(listener) {
    listeners.add(listener);
    timer ??= setInterval(move, EVERY_MS);
    move();
    return () => {
      listeners.delete(listener);
      if (listeners.size > 0) return;
      clearInterval(timer);
      timer = undefined;
    };
  },
};
