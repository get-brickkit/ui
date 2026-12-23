import {
  DAY,
  type Incident,
  type ResponsePoint,
  type Service,
  type UptimeDay,
} from "../registry/core/uptime";
import { AT, MINUTE } from "./requests";

/** In the middle of a day, so the last one has begun. */
export const NOW = AT - (AT % DAY) + 14.7 * 3_600_000;
const DOWN_SINCE = NOW - 252_000;

/** The last 90 days, with minutes of downtime by how many days ago. */
const days = (downtime: Record<number, number>, checked = 90): UptimeDay[] =>
  Array.from({ length: 90 }, (_, index) => {
    const ago = 89 - index;
    const at = NOW - (NOW % DAY) - ago * DAY;
    return {
      at,
      checkedMs: ago >= checked ? 0 : Math.min(DAY, NOW - at),
      downMs: ago >= checked ? 0 : (downtime[ago] ?? 0) * MINUTE,
    };
  });

const service = (
  id: string,
  name: string,
  address: string,
  durationMs: number,
  downtime: Record<number, number> = {},
  checked?: number,
): Service => ({
  id,
  name,
  address,
  state: "up",
  since: NOW - 55 * DAY,
  checkedAt: NOW - 12_000,
  everyMs: 30_000,
  durationMs,
  days: days(downtime, checked),
});

export const UP: Service[] = [
  service("storefront", "Storefront", "shop.dev", 89, { 55: 14 }),
  service("orders", "Orders API", "api.shop.dev/orders", 113, {
    17: 4,
    55: 34,
  }),
  service("payments", "Payments", "pay.shop.dev/health", 240, {
    28: 2,
    55: 38,
  }),
  service("search", "Search", "search.shop.dev", 42, { 71: 7 }),
  service("sign-in", "Sign in", "auth.shop.dev", 57),
  service("images", "Images", "img.shop.dev", 31, {}, 62),
];
/** The same services with some of them changed. */
export const change = (changes: Record<string, Partial<Service>>): Service[] =>
  UP.map((each) => ({ ...each, ...changes[each.id] }));

const down = {
  state: "down",
  since: DOWN_SINCE,
  durationMs: null,
  days: days({ 0: 4.2, 28: 2, 55: 38 }),
} satisfies Partial<Service>;
export const DOWN = change({
  payments: down,
  search: { state: "slow", since: DOWN_SINCE, durationMs: 960 },
});
export const TWO_DOWN = change({
  payments: down,
  orders: { state: "down", since: NOW - 60_000, durationMs: null },
});
/** The checks stopped twelve minutes ago. */
export const STOPPED = change(
  Object.fromEntries(
    UP.map(({ id }) => [id, { checkedAt: NOW - 12 * MINUTE }]),
  ),
);

/** A day of answers, one for each quarter of an hour. */
export const POINTS: ResponsePoint[] = Array.from(
  { length: 96 },
  (_, index) => ({
    ms: Math.round(
      240 +
        40 * Math.sin(index / 9) +
        45 * Math.sin(index * 2.7) * Math.cos(index),
    ),
  }),
);
export const DOWN_POINTS: ResponsePoint[] = POINTS.map(({ ms }, index) =>
  index > 92
    ? { ms: null, down: true }
    : { ms: index > 86 ? ms! + (index - 86) * 95 : ms },
);
export const GAP_POINTS: ResponsePoint[] = POINTS.map((point, index) =>
  index > 40 && index < 52
    ? { ms: null }
    : index > 70 && index < 74
      ? { ms: null, down: true }
      : point,
);

export const STEP_MS = 15 * MINUTE;
export const SINCE = DOWN_SINCE;

const began = NOW - (NOW % DAY) - 55 * DAY + 14.25 * 3_600_000;
const PAST: Incident = {
  id: "database",
  title: "Orders and payments refused requests",
  startedAt: began,
  endedAt: began + 38 * MINUTE,
  steps: [
    { id: "down", at: began, tone: "bad", text: "Down from three places" },
    {
      id: "moved",
      at: began + 17 * MINUTE,
      text: "The database moved to its standby",
    },
    {
      id: "up",
      at: began + 38 * MINUTE,
      tone: "good",
      text: "Up again",
      note: "From all three places",
    },
  ],
};
export const PAST_INCIDENTS: Incident[] = [PAST];
export const INCIDENTS: Incident[] = [
  {
    id: "payments",
    title: "Payments does not answer",
    startedAt: DOWN_SINCE,
    endedAt: null,
    steps: [
      {
        id: "first",
        at: DOWN_SINCE,
        tone: "bad",
        text: "First check without an answer",
        note: "No reply after 10 seconds",
      },
      {
        id: "down",
        at: DOWN_SINCE + MINUTE,
        tone: "bad",
        text: "Down from three places",
        note: "Frankfurt, Mumbai and Virginia",
      },
      {
        id: "told",
        at: DOWN_SINCE + 62_000,
        text: "Told the on-call team",
        note: "Slack and a phone call",
      },
      {
        id: "looks",
        at: DOWN_SINCE + 3 * MINUTE,
        text: "Ana is looking at it",
        note: "From Slack",
      },
    ],
  },
  PAST,
];
