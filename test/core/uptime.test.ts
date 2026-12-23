import { describe, expect, it } from "vitest";
import {
  beganText,
  DAY,
  dayForKey,
  dayText,
  downShare,
  everyText,
  keepOrder,
  lengthText,
  passingText,
  readResponse,
  responsePoints,
  responseText,
  sortIncidents,
  sortServices,
  stateAt,
  statusOf,
  uptimeDays,
  uptimeText,
  type Check,
  type Service,
  type UptimeDay,
} from "~registry/core/uptime";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
/** Noon, a hundred days in. */
const NOW = 100 * DAY + 12 * HOUR;
const EVERY = 30_000;

const check = (at: number, ok = true, durationMs = 100): Check => ({
  at,
  ok,
  durationMs: ok ? durationMs : null,
});
/** One check every thirty seconds, from one moment up to another. */
const checked = (from: number, to: number, ok = true): Check[] =>
  Array.from({ length: (to - from) / EVERY }, (_, index) =>
    check(from + index * EVERY, ok),
  );
const day = (checkedMs: number, downMs = 0): UptimeDay => ({
  at: NOW,
  checkedMs,
  downMs,
});

describe("days from checks", () => {
  const options = { now: NOW, everyMs: EVERY, count: 3 };

  it("counts what was checked, and what of it was down", () => {
    const today = 100 * DAY;
    const days = uptimeDays(
      [
        ...checked(today, today + HOUR),
        ...checked(today + HOUR, today + 2 * HOUR, false),
        ...checked(today + 2 * HOUR, NOW),
      ],
      options,
    );
    expect(days.map(({ at }) => at)).toEqual([98 * DAY, 99 * DAY, today]);
    expect(days[0]).toMatchObject({ checkedMs: 0, downMs: 0 });
    expect(days[2]).toMatchObject({ checkedMs: 12 * HOUR, downMs: HOUR });
  });

  it("does not count a time that nobody checked, as up or as down", () => {
    const today = 100 * DAY;
    const [, , last] = uptimeDays(
      [
        ...checked(today, today + HOUR, false),
        // The checks stopped for hours, with a failure as the last word.
        ...checked(NOW - HOUR, NOW),
      ],
      options,
    );
    expect(last).toMatchObject({ checkedMs: 2 * HOUR, downMs: HOUR });
    // One check that came a little late is no gap.
    const [, , late] = uptimeDays([check(today), check(today + 45_000)], {
      ...options,
      now: today + MINUTE,
    });
    expect(late!.checkedMs).toBe(MINUTE);
  });

  it("splits what goes on over midnight, in any order, also from before", () => {
    const midnight = 100 * DAY;
    const days = uptimeDays(
      checked(midnight - HOUR, midnight + HOUR, false).reverse(),
      { ...options, now: midnight + HOUR },
    );
    expect(days.map(({ downMs }) => downMs)).toEqual([0, HOUR, HOUR]);
    const old = uptimeDays([check(0), check(98 * DAY - 10_000, false)], {
      ...options,
      now: 98 * DAY + 10_000,
      count: 1,
    });
    expect(old[0]).toMatchObject({ checkedMs: 10_000, downMs: 10_000 });
  });
});

describe("uptime", () => {
  it.each([
    [[day(DAY)], "100%"],
    // One second in ninety days.
    [[day(90 * DAY, 1000)], "99.99%"],
    [[day(1_000_000, 40)], "99.99%"],
    [[day(10_000, 1)], "99.99%"],
    [[day(10_000, 6)], "99.94%"],
    [[day(3, 1)], "66.66%"],
    [[day(2, 1)], "50.00%"],
    [[day(DAY, DAY)], "0%"],
    [[day(DAY, DAY - 1)], "<0.01%"],
    // It cannot be down for longer than somebody looked.
    [[day(10, 50)], "0%"],
    [[day(0), day(0)], null],
    [[], null],
    // An empty day changes nothing.
    [[day(0), day(10_000, 6)], "99.94%"],
  ])("%j is %s", (days, text) => {
    expect(uptimeText(days)).toBe(text);
  });

  it("reads a day out", () => {
    const at = Date.UTC(2025, 9, 29);
    const text = (checkedMs: number, downMs = 0, isLast = false) =>
      dayText({ at, checkedMs, downMs }, isLast);
    expect(text(DAY, 38 * MINUTE)).toBe("29 October: down for 38 minutes");
    expect(text(DAY)).toBe("29 October: no downtime");
    expect(text(DAY, 20_000)).toMatch(/down for less than a minute$/);
    expect(text(0)).toBe("29 October: not checked");
    expect(text(DAY, DAY)).toMatch(/down all the time$/);
    expect(text(3 * HOUR)).toMatch(/no downtime, checked for 3 hours$/);
    // Today is not over yet.
    expect(text(3 * HOUR, 0, true)).toBe("29 October: no downtime");
  });

  it("draws a little downtime so that it can be seen, and none as none", () => {
    expect(downShare(day(DAY))).toBe(0);
    expect(downShare(day(DAY, 1000))).toBeGreaterThan(0.1);
    expect(downShare(day(DAY, 45 * MINUTE))).toBe(0.5);
    expect(downShare(day(DAY, DAY))).toBe(1);
    expect(downShare(day(0))).toBeNull();
  });

  it.each([
    ["ArrowLeft", 5, 4],
    ["ArrowLeft", 0, 0],
    ["ArrowRight", 89, 89],
    ["PageDown", 10, 3],
    ["Home", 50, 0],
    ["End", 50, 89],
    ["a", 5, null],
    ["constructor", 5, null],
  ])("%s from day %i goes to %s", (key, at, to) => {
    expect(dayForKey(key, at, 90)).toBe(to);
  });
});

const service = (id: string, more: Partial<Service> = {}): Service => ({
  id,
  name: id,
  state: "up",
  since: NOW - DAY,
  checkedAt: NOW - 10_000,
  everyMs: EVERY,
  durationMs: 100,
  days: [],
  ...more,
});
const down = (id: string, more: Partial<Service> = {}) =>
  service(id, { state: "down", since: NOW - 252_000, ...more });
const lost = (id: string, more: Partial<Service> = {}) =>
  service(id, { checkedAt: NOW - 12 * MINUTE, ...more });

describe("what somebody can know", () => {
  it("does not trust a state once three checks are missing", () => {
    const at = (ago: number) =>
      stateAt(service("a", { checkedAt: NOW - ago }), NOW);
    expect(at(90_000)).toBe("up");
    expect(at(90_001)).toBe("unknown");
    expect(stateAt(lost("a", { state: "down" }), NOW)).toBe("unknown");
    expect(stateAt(service("a", { checkedAt: null }), null)).toBe("unknown");
    // A server does not know the time.
    expect(stateAt(lost("a"), null)).toBe("up");
  });

  it("puts what needs somebody first, and keeps your order in the rest", () => {
    const services = [
      service("a"),
      service("b", { state: "slow" }),
      lost("c"),
      service("d"),
      down("e"),
    ];
    expect(
      sortServices(services, NOW)
        .map(({ id }) => id)
        .join(""),
    ).toBe("ecbad");
    expect(
      sortServices([...services, down("a")], NOW)
        .map(({ id }) => id)
        .join(""),
    ).toBe("aecbd");
  });

  it("keeps the order that somebody has in front of them", () => {
    const now = [down("c"), service("a"), service("new"), service("b")];
    expect(keepOrder(now, ["a", "b", "c"]).map(({ id }) => id)).toEqual([
      "a",
      "b",
      "c",
      "new",
    ]);
  });
});

describe("the sentence", () => {
  const say = (services: Service[], lastOutageAt?: number, now = NOW) => {
    const { headline, before, since, after } = statusOf(
      services,
      now,
      lastOutageAt,
    );
    const time = since === null ? "" : passingText(now - since);
    return `${headline} | ${before}${time}${after}`;
  };
  const three = [service("A"), service("B"), service("C")];

  it.each([
    [
      "none",
      [],
      "Nothing is checked yet | Add a service, and it shows up here.",
    ],
    ["all up", three, "Everything is up | All three services answer."],
    [
      "the only one is up",
      [service("A")],
      "Everything is up | The service answers.",
    ],
    [
      "one is down",
      [...three, down("Payments")],
      "Payments is down | For 4m 12s. The other three services answer.",
    ],
    [
      "one of two is down",
      [service("A"), down("Payments")],
      "Payments is down | For 4m 12s. The other service answers.",
    ],
    [
      "the only one is down",
      [down("Payments")],
      "Payments is down | For 4m 12s.",
    ],
    [
      "a name in small letters",
      [service("A"), down("api")],
      "api is down | For 4m 12s. The other service answers.",
    ],
    [
      "two are down, since the first of them",
      [...three, down("X"), down("Y", { since: NOW - 60_000 })],
      "X and Y are down | For 4m 12s. The other three services answer.",
    ],
    [
      "three are down",
      [service("A"), down("X"), down("Y"), down("Z")],
      "Three services are down | For 4m 12s. They are X, Y and Z. The other service answers.",
    ],
    [
      "all are down",
      [down("X"), down("Y")],
      "Everything is down | For 4m 12s.",
    ],
    [
      "one is slow",
      [...three, service("S", { state: "slow", since: NOW - MINUTE })],
      "S is slow | For 1m 00s. All four services answer.",
    ],
    [
      "one is down and one is slow",
      [service("A"), down("X"), service("S", { state: "slow" })],
      "X is down | For 4m 12s. The other two services answer.",
    ],
    [
      "one is down and nobody knows about another",
      [service("A"), down("X"), lost("L")],
      "X is down | For 4m 12s. One answers. We cannot tell about L.",
    ],
    [
      "nobody knows about one",
      [...three, lost("L")],
      "Everything we can check is up | We cannot tell about L.",
    ],
    [
      "the checks stopped",
      [lost("A"), lost("B", { state: "down" })],
      "We cannot tell right now | The last check was 12m 00s ago.",
    ],
    [
      "nobody has checked yet",
      [service("A", { checkedAt: null })],
      "We cannot tell right now | Nobody has checked yet.",
    ],
  ])("%s", (_, services, text) => {
    expect(say(services)).toBe(text);
  });

  it("says how long ago the last outage was, when there is none", () => {
    expect(say(three, NOW - 55 * DAY)).toMatch(
      /The last outage ended 55 days ago\.$/,
    );
    expect(say(three, NOW - 26 * HOUR - 5 * MINUTE)).toMatch(/26 hours ago\.$/);
    expect(say(three, NOW - 1000)).toMatch(/ended a moment ago\.$/);
    expect(say([...three, down("X")], NOW - DAY)).not.toMatch(/last outage/);
  });

  it("counts a service that came twice once, and hides nothing in a name", () => {
    expect(say([service("A"), service("A")])).toMatch(/The service answers/);
    expect(say([down("Pay\u202ements"), service("A")])).toMatch(
      /^Pay\\u202ements is down/,
    );
  });
});

describe("how long an answer takes", () => {
  it("takes the middle answer of each stretch, and knows a gap from an outage", () => {
    const points = responsePoints(
      [
        check(0, true, 10),
        check(1, true, 30),
        check(2, true, 5000),
        check(3, false),
        check(100, false),
        check(300, true, 20),
        check(999, true, 1),
      ],
      { from: 0, to: 400, stepMs: 100 },
    );
    expect(points).toEqual([
      { ms: 30 },
      { ms: null, down: true },
      { ms: null },
      { ms: 20 },
    ]);
    const { outages, history, latest, usual, words } = readResponse(points);
    expect(history).toEqual([30, null, null, 20]);
    expect([latest, usual]).toEqual([20, 25]);
    // From the last answer, and not over the gap.
    expect(outages).toHaveLength(1);
    expect(outages[0]!.left).toBe(0);
    expect(outages[0]!.width).toBeCloseTo(33.33);
    expect(words(MINUTE)).toBe(
      "Answers took between 20ms and 30ms. There was no answer for 1 minute. Nobody checked for 1 minute.",
    );
  });

  it("marks an outage that still goes on up to the end", () => {
    const { outages } = readResponse([
      { ms: 1 },
      { ms: 1 },
      { ms: null, down: true },
      { ms: null, down: true },
      { ms: null, down: true },
    ]);
    expect(outages).toEqual([{ left: 25, width: 75 }]);
    expect(readResponse([]).outages).toEqual([]);
    expect(readResponse([{ ms: null, down: true }]).outages).toEqual([
      { left: 0, width: 100 },
    ]);
  });

  it("says no number when there is no answer now", () => {
    const chart = { latest: 240 };
    expect(responseText("up", chart, null).headline).toBe("240ms");
    expect(responseText("down", chart, "20:09")).toMatchObject({
      headline: "No answer",
      note: "since 20:09",
    });
    expect(responseText("unknown", chart, null).headline).toBe("No checks");
    expect(responseText("up", { latest: null }, null).headline).toBe(
      "No checks",
    );
  });
});

it("writes lengths of time the way people say them", () => {
  expect(lengthText(59_000)).toBe("less than a minute");
  expect(lengthText(MINUTE)).toBe("1 minute");
  expect(lengthText(72 * MINUTE)).toBe("1 hour 12 minutes");
  expect(lengthText(3 * DAY + HOUR)).toBe("3 days");
  expect(passingText(252_000)).toBe("4m 12s");
  expect(passingText(5 * DAY)).toBe("5 days");
  expect(everyText(30_000)).toBe("30s");
  expect(everyText(5 * MINUTE)).toBe("5m");
  expect(beganText(DAY)).toBe("24 hours ago");
  expect(beganText(7 * DAY)).toBe("7 days ago");
});

it("lists what goes on first, and the newest step first, each once", () => {
  const step = (id: string, at: number) => ({ id, at, text: id });
  const sorted = sortIncidents([
    { id: "old", title: "", startedAt: 1, endedAt: 2, steps: [] },
    { id: "new", title: "", startedAt: 9, endedAt: 10, steps: [] },
    {
      id: "open",
      title: "",
      startedAt: 5,
      endedAt: null,
      steps: [step("a", 1), step("c", 3), step("b", 3), step("a", 2)],
    },
  ]);
  expect(sorted.map(({ id }) => id)).toEqual(["open", "new", "old"]);
  expect(sorted[0]!.steps.map(({ id, at }) => `${id}${at}`)).toEqual([
    "b3",
    "c3",
    "a2",
  ]);
});
