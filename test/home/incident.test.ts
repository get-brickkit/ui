import { describe, expect, test } from "vitest";
import {
  clockText,
  decide,
  errorRate,
  INSTANCES,
  POINTS,
  services,
  ship,
  start,
  tick,
  timeLeft,
  trace,
  uptime,
  type Incident,
  type Phase,
} from "@/home/incident";

const run = (state: Incident, ticks: number) => {
  for (let index = 0; index < ticks; index++) state = tick(state);
  return state;
};
/** Goes on until the phase is reached, and fails when it never is. */
const until = (state: Incident, phase: Phase) => {
  for (let index = 0; index < 100; index++) {
    if (state.phase === phase) return state;
    state = tick(state);
  }
  throw new Error(`never ${phase}, still ${state.phase}`);
};

describe("the first wall", () => {
  const first = start(7);

  test("is healthy, with history in every panel", () => {
    expect(first.phase).toBe("healthy");
    expect(errorRate(first)).toBeLessThan(1);
    expect(first.errors).toHaveLength(POINTS);
    expect(new Set(first.errors).size).toBeGreaterThan(POINTS / 2);
    expect(first.logs.length).toBeGreaterThanOrEqual(9);
    expect(first.audit).toHaveLength(4);
    expect(services(first).every((row) => row.tone === "good")).toBe(true);
  });

  test("is the same on the server and in the browser", () => {
    expect(start(7)).toEqual(first);
    expect(start(8)).not.toEqual(first);
    expect(JSON.parse(JSON.stringify(first))).toEqual(first);
  });
});

describe("one incident", () => {
  test("goes round by itself, and Dana approves when nobody does", () => {
    const failing = until(start(7), "asking");
    expect(errorRate(failing)).toBeGreaterThan(5);
    expect(failing.updated).toBe(INSTANCES);
    const rolling = until(failing, "rolling");
    expect(rolling.audit[0]).toMatchObject({
      who: "Dana",
      did: "approved the rollback to 8c1d2e0",
    });
    // She was in time.
    expect(timeLeft(run(failing, 50))).not.toBe("0:00");
    const well = until(rolling, "healthy");
    expect(well.updated).toBe(0);
    expect(errorRate(well)).toBeLessThan(1);
    expect(until(well, "deploying").phase).toBe("deploying");
  });

  test("takes one deploy at a time", () => {
    const shipped = ship(start(7));
    expect(shipped.phase).toBe("deploying");
    expect(ship(shipped)).toEqual(shipped);
  });

  test("takes one decision, and only when it asks", () => {
    const first = start(7);
    expect(decide(first, true)).toEqual(first);
    const approved = decide(until(first, "asking"), true);
    expect(approved).toMatchObject({ phase: "rolling", decidedBy: "You" });
    expect(decide(approved, false)).toEqual(approved);
  });

  test("asks again after it was denied", () => {
    const denied = decide(until(start(7), "asking"), false);
    expect(denied).toMatchObject({ phase: "denied", updated: INSTANCES });
    const again = until(denied, "asking");
    expect(errorRate(again)).toBeGreaterThan(5);
  });

  test("does not write to the state it was given", () => {
    const state = until(start(7), "asking");
    const copy = structuredClone(state);
    decide(state, true);
    tick(state);
    expect(state).toEqual(copy);
  });
});

test("over many incidents every panel stays the size it is", () => {
  let state = start(3);
  for (let index = 0; index < 2000; index++) {
    state = tick(state);
    expect(state.errors).toHaveLength(POINTS);
    expect(state.checks).toHaveLength(44);
    expect(state.audit).toHaveLength(4);
    expect(state.updated).toBeGreaterThanOrEqual(0);
    expect(state.updated).toBeLessThanOrEqual(INSTANCES);
    const { running, waiting, failed } = state.jobs;
    expect(running + waiting + failed).toBeLessThanOrEqual(120);
    expect(uptime(state)).toBeLessThan(100);
    for (const span of trace(state)) {
      expect(span.from + span.size).toBeLessThanOrEqual(1);
    }
    const ids = state.logs.map((line) => line.id);
    expect(new Set(ids).size).toBe(ids.length);
  }
});

test("log lines are in the order of their times", () => {
  const { logs } = run(ship(start(7)), 70);
  const times = logs.map((line) => line.at);
  expect(times).toEqual(times.toSorted((a, b) => a - b));
});

test("a clock reads as hours, minutes and seconds", () => {
  expect(clockText(3 * 3600 + 5 * 60 + 9)).toBe("03:05:09");
});
