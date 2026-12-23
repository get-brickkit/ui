import {
  DAY,
  type Incident,
  type Service,
  type UptimeDay,
} from "../registry/core/uptime";

const T = 1_766_400_000_000;
const LONG = "a-very-long-name-without-any-place-to-break-it-".repeat(5);
const EVIL = '<img src=x onerror="alert(1)">\u202e\u200b';

const days = (count: number, downMs = 0): UptimeDay[] =>
  Array.from({ length: count }, (_, index) => ({
    at: T - (count - index) * DAY,
    checkedMs: index % 7 === 3 ? 0 : DAY,
    downMs: index % 5 === 0 ? downMs : 0,
  }));
const service = (id: string, more: Partial<Service> = {}): Service => ({
  id,
  name: `Service ${id}`,
  address: `${id}.shop.dev`,
  state: "up",
  since: T - DAY,
  checkedAt: T - 1000,
  everyMs: 30_000,
  durationMs: 100,
  days: days(90, 60_000),
  ...more,
});
const many = Array.from({ length: 200 }, (_, index) =>
  service(String(index), {
    state: index % 40 === 7 ? "down" : index % 30 === 4 ? "slow" : "up",
  }),
);
const awkward = [
  service("1", {
    name: LONG,
    address: LONG,
    state: "down",
    since: T - 400 * DAY,
    durationMs: null,
    days: days(365, DAY),
  }),
  service("2", { name: EVIL, address: EVIL, state: "slow", days: [] }),
  service("3", { name: "", address: "", checkedAt: null, days: days(1) }),
  service("4", { name: "إعادة نشر خدمة الدفع", durationMs: 99_999_999 }),
];

const incidents: Incident[] = Array.from({ length: 60 }, (_, index) => ({
  id: String(index),
  title: [LONG, EVIL, "إعادة نشر", "x"][index % 4]!,
  startedAt: T - index * 3 * DAY,
  endedAt: index === 0 ? null : T - index * 3 * DAY + (index % 3) * DAY,
  steps: Array.from({ length: index === 1 ? 80 : 3 }, (__, step) => ({
    id: String(step),
    at: T - index * 3 * DAY + step * 7 * 3_600_000,
    text: step === 1 ? LONG : EVIL,
    note: LONG,
    tone: step === 0 ? "bad" : "good",
  })),
}));

/** Services that no design has in mind: long, hostile and very many. */
export const WORST_UPTIME: Record<string, Record<string, unknown>> = {
  "status-banner": {
    "long name": { services: awkward.slice(0, 2), now: T },
    "200 services": { services: many, now: T },
  },
  "service-list": {
    "200 services": { services: many, now: T },
    "awkward text": { services: awkward, now: T, firstOpen: "1" },
  },
  "response-chart": {
    "10000 points": {
      points: Array.from({ length: 10_000 }, (_, index) =>
        index % 900 < 30
          ? { ms: null, down: index % 1800 < 900 }
          : { ms: 100 + ((index * 7919) % 900) },
      ),
      stepMs: 60_000,
      everyMs: 60_000,
    },
    "one slow answer": { points: [{ ms: 99_999_999 }], stepMs: 1, everyMs: 1 },
  },
  "incident-timeline": { "awkward text": { incidents, now: T } },
};
