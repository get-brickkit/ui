/*
 * What the uptime screen shows until you give it your own: a small shop, whose
 * payments stop answering for ten minutes and then come back. Put your own
 * `uptimeFeed` here, under the same name.
 *
 * All of it follows from the time, so a server and a browser draw the same
 * page, and a test can ask for any moment.
 */
import {
  DAY,
  type Incident,
  type IncidentStep,
  type ResponsePoint,
  type UptimeDay,
} from "./uptime";
import type { UptimeFeed, UptimeSnapshot, WatchedService } from "./uptime-feed";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const DAYS = 90;
const EVERY_MS = 30 * SECOND;
const STEP_MS = 15 * MINUTE;
const STEPS = DAY / STEP_MS;

/** The first render, before anybody knows what time it is. */
export const FIRST_UPTIME_AT = 1_766_447_999_000;
/** Payments are down this long, and again after this long. */
const DOWN_FOR = 10 * MINUTE;
const DOWN_EVERY = 40 * MINUTE;
/** How long they are down already when somebody comes. */
const DOWN_SINCE = 252 * SECOND;

/** Minutes of downtime, by how many days ago. */
type Downtime = Readonly<Record<number, number>>;
type Shop = {
  id: string;
  name: string;
  address: string;
  /** How long it takes to answer, and how much that varies. */
  usual: number;
  varies: number;
  downtime: Downtime;
  /** Checked for so many days. */
  days?: number;
  /** Slow while payments are down. */
  waits?: boolean;
};
const PAYMENTS = "payments";
const SHOP: readonly Shop[] = [
  {
    id: PAYMENTS,
    name: "Payments",
    address: "pay.shop.dev/health",
    usual: 240,
    varies: 60,
    downtime: { 28: 2, 55: 38 },
  },
  {
    id: "storefront",
    name: "Storefront",
    address: "shop.dev",
    usual: 86,
    varies: 18,
    downtime: { 55: 14 },
  },
  {
    id: "orders",
    name: "Orders API",
    address: "api.shop.dev/orders",
    usual: 118,
    varies: 26,
    downtime: { 17: 4, 55: 34 },
  },
  {
    id: "search",
    name: "Search",
    address: "search.shop.dev",
    usual: 42,
    varies: 14,
    downtime: { 71: 7 },
    waits: true,
  },
  {
    id: "sign-in",
    name: "Sign in",
    address: "auth.shop.dev",
    usual: 64,
    varies: 12,
    downtime: {},
  },
  {
    id: "images",
    name: "Images",
    address: "img.shop.dev",
    usual: 31,
    varies: 9,
    downtime: {},
    days: 62,
  },
];

/** A number from 0 up to 1 that is always the same for the same two. */
function chance(seed: number, index: number): number {
  const mixed = Math.imul(seed * 7919 + index + 1, 2_654_435_761) >>> 0;
  return (Math.imul(mixed ^ (mixed >>> 15), 2_246_822_519) >>> 0) / 2 ** 32;
}

function daysOf(shop: Shop, now: number, downNow: number): UptimeDay[] {
  const today = Math.floor(now / DAY) * DAY;
  return Array.from({ length: DAYS }, (_, index) => {
    const ago = DAYS - 1 - index;
    const at = today - ago * DAY;
    const checkedMs = ago >= (shop.days ?? DAYS) ? 0 : Math.min(DAY, now - at);
    const downMs = (shop.downtime[ago] ?? 0) * MINUTE + (ago ? 0 : downNow);
    return { at, checkedMs, downMs: Math.min(checkedMs, downMs) };
  });
}

function pointsOf(
  shop: Shop,
  seed: number,
  /** What is wrong with it now, and for how long. */
  trouble: "down" | "slow" | null,
): ResponsePoint[] {
  return Array.from({ length: STEPS }, (_, index) => {
    const left = STEPS - 1 - index;
    const wave = (Math.sin(index / 9) + 1) * shop.varies * 0.5;
    const luck = (chance(seed, index) - 0.5) * 2 * shop.varies;
    // It gets slower for an hour or two, and then there is no answer.
    const queue = trouble === "down" && left < 9 ? (9 - left) * 95 : 0;
    const waits = trouble === "slow" && left < 24 ? 120 + 2 * luck : 0;
    return trouble === "down" && left < 3
      ? { ms: null, down: true }
      : {
          ms: Math.max(
            12,
            Math.round(shop.usual + wave + luck + queue + waits),
          ),
        };
  });
}

const step = (
  id: string,
  at: number,
  text: string,
  note?: string,
  tone?: IncidentStep["tone"],
): IncidentStep => ({
  id,
  at,
  text,
  ...(note ? { note } : {}),
  ...(tone ? { tone } : {}),
});

function outageAt(startedAt: number, now: number): Incident {
  const steps = [
    step(
      "first",
      startedAt,
      "First check without an answer",
      "No reply after 10 seconds",
      "bad",
    ),
    step(
      "down",
      startedAt + MINUTE,
      "Down from three places",
      "Frankfurt, Mumbai and Virginia",
      "bad",
    ),
    step(
      "told",
      startedAt + 62 * SECOND,
      "Told the on-call team",
      "Slack and a phone call",
    ),
    step("looks", startedAt + 3 * MINUTE, "Ana is looking at it", "From Slack"),
    step(
      "moved",
      startedAt + 8 * MINUTE,
      "Payments go to the second provider",
      "From Slack",
    ),
    step(
      "up",
      startedAt + DOWN_FOR,
      "Up again",
      "From all three places",
      "good",
    ),
  ];
  const isOver = now >= startedAt + DOWN_FOR;
  return {
    id: `outage ${startedAt}`,
    title: isOver ? "Payments did not answer" : "Payments does not answer",
    startedAt,
    endedAt: isOver ? startedAt + DOWN_FOR : null,
    steps: steps.filter(({ at }) => at <= now),
  };
}

function lastOutage(now: number): Incident {
  // In the afternoon of the day that the bars of three services show.
  const startedAt = Math.floor(now / DAY) * DAY - 55 * DAY + 14.25 * 3_600_000;
  const after = (minutes: number) => startedAt + minutes * MINUTE;
  return {
    id: "database",
    title: "Orders and payments refused requests",
    startedAt,
    endedAt: after(38),
    steps: [
      step("down", startedAt, "Down from three places", undefined, "bad"),
      step("moved", after(17), "The database moved to its standby"),
      step("up", after(38), "Up again", "From all three places", "good"),
    ],
  };
}

/** The shop at a moment. `origin` is when somebody began to look. */
export function uptimeAt(now: number, origin: number): UptimeSnapshot {
  const first = origin - DOWN_SINCE;
  const round = Math.max(0, Math.floor((now - first) / DOWN_EVERY));
  const startedAt = first + round * DOWN_EVERY;
  const isDown = now >= startedAt && now < startedAt + DOWN_FOR;
  const passed = Math.max(0, Math.min(DOWN_FOR, now - startedAt));
  const checkedAt = now - ((now - first) % EVERY_MS);
  return {
    now,
    services: SHOP.map((shop, seed): WatchedService => {
      const trouble =
        !isDown || now < startedAt
          ? null
          : shop.id === PAYMENTS
            ? "down"
            : shop.waits
              ? "slow"
              : null;
      const isPayments = shop.id === PAYMENTS;
      const points = pointsOf(shop, seed, trouble);
      const { id, name, address } = shop;
      return {
        id,
        name,
        address,
        state: trouble ?? "up",
        since: isDown
          ? startedAt
          : Math.max(startedAt + DOWN_FOR, now - 55 * DAY),
        checkedAt,
        everyMs: EVERY_MS,
        durationMs: points.at(-1)!.ms,
        days: daysOf(shop, now, isPayments ? round * DOWN_FOR + passed : 0),
        points,
      };
    }),
    incidents: [
      ...Array.from({ length: Math.min(3, round + 1) }, (_, back) =>
        outageAt(startedAt - back * DOWN_EVERY, now),
      ),
      lastOutage(now),
    ],
  };
}

// The feed

const first = uptimeAt(FIRST_UPTIME_AT, FIRST_UPTIME_AT);
let origin: number | null = null;
let current = first;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();

/** What can be another one at another moment. The rest is only the time. */
const sayAll = ({ services, incidents }: UptimeSnapshot) =>
  [
    services[0]!.checkedAt,
    ...incidents.map(({ id, steps }) => `${id} ${steps.length}`),
  ].join();
const move = () => {
  const now = Date.now();
  origin ??= now;
  const next = uptimeAt(now, origin);
  if (sayAll(next) === sayAll(current)) return;
  current = next;
  for (const each of listeners) each();
};

export const uptimeFeed: UptimeFeed = {
  first,
  stepMs: STEP_MS,
  get: () => current,
  subscribe(listener) {
    listeners.add(listener);
    timer ??= setInterval(move, SECOND);
    move();
    return () => {
      listeners.delete(listener);
      if (listeners.size > 0) return;
      clearInterval(timer);
      timer = undefined;
    };
  },
};
