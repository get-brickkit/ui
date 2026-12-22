import { describe, expect, it } from "vitest";
import type { RunEvent } from "~registry/core/run-events";
import { parseRunEvent } from "~registry/core/run-events";
import {
  emptyRun,
  findTool,
  reduceRun,
  type RunState,
} from "~registry/core/run-state";
import { log, LOGS } from "../logs";

const replay = (events: RunEvent[], from: RunState = emptyRun("r")) =>
  events.reduce(reduceRun, from);

/** mulberry32: small, and the same numbers for the same seed. */
function random(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Delivers `events` the way a bad network does, with reconnects on the way. */
function deliverBadly(events: RunEvent[], seed: number): RunState {
  const next = random(seed);
  const pick = (count: number) => Math.floor(next() * count);
  let state = emptyRun("r");
  while (state.lastSeq < events.length) {
    // The page reloads, and asks for what comes after the stored state.
    state = JSON.parse(JSON.stringify(state)) as RunState;
    const sent = events.filter((event) => event.seq > state.lastSeq);
    for (let copies = pick(6); copies > 0; copies--) {
      sent.splice(pick(sent.length + 1), 0, events[pick(events.length)]!);
    }
    for (let swaps = pick(sent.length * 2); swaps > 0; swaps--) {
      const a = pick(sent.length);
      const b = Math.min(sent.length - 1, a + pick(5));
      [sent[a], sent[b]] = [sent[b]!, sent[a]!];
    }
    // The connection breaks somewhere, or not at all.
    const upTo = next() < 0.3 ? sent.length : pick(sent.length + 1);
    state = replay(sent.slice(0, upTo), state);
  }
  return state;
}

describe("reduceRun", () => {
  for (const [name, events] of Object.entries(LOGS)) {
    it(`ends the same however the events arrive: ${name}`, () => {
      const clean = replay(events);
      expect(clean.held).toEqual([]);
      for (let seed = 1; seed <= 500; seed++) {
        expect(deliverBadly(events, seed), `seed ${seed}`).toEqual(clean);
      }
    });
  }

  it("gives back the same object for an event it has seen", () => {
    const [first, second, third] = LOGS["still running"]!;
    const state = replay([first!, third!]);
    expect(reduceRun(state, first!)).toBe(state);
    expect(reduceRun(state, third!)).toBe(state);
    expect(reduceRun(state, second!).lastSeq).toBe(3);
  });

  it("holds events that skip ahead, and says so", () => {
    const events = LOGS["approved after a retry"]!;
    const state = replay([events[0]!, events[3]!, events[2]!]);
    expect(state.lastSeq).toBe(1);
    expect(state.held.map((event) => event.seq)).toEqual([3, 4]);
    expect(state.items).toEqual([]);
    const filled = reduceRun(state, events[1]!);
    expect(filled.lastSeq).toBe(4);
    expect(filled.held).toEqual([]);
  });

  it("does not let a call that is over change", () => {
    const events = log(
      { type: "run.started" },
      { type: "tool.started", callId: "a", name: "x" },
      { type: "approval.requested", callId: "a" },
      { type: "approval.expired", callId: "a" },
      { type: "approval.resolved", callId: "a", decision: "approved" },
      { type: "tool.attempt.started", callId: "a", attempt: 1 },
    );
    expect(findTool(replay(events), "a")?.status.type).toBe("expired");
  });

  it("counts an event of a type it does not know", () => {
    const state = reduceRun(emptyRun("r"), {
      seq: 1,
      at: 1,
      type: "tool.thinking",
    } as never);
    expect(state.lastSeq).toBe(1);
    expect(state.items).toEqual([]);
  });

  it("keeps an approval when the server never sent the whole input", () => {
    const events = log(
      { type: "run.started" },
      { type: "tool.started", callId: "a", name: "x" },
      { type: "tool.input.delta", callId: "a", delta: '{"n":1}' },
      { type: "approval.requested", callId: "a" },
    );
    expect(findTool(replay(events), "a")?.status).toMatchObject({
      type: "awaiting-approval",
      input: { n: 1 },
    });
  });
});

describe("parseRunEvent", () => {
  it("accepts every event in the logs", () => {
    for (const event of Object.values(LOGS).flat()) {
      expect(parseRunEvent(JSON.parse(JSON.stringify(event)))).toEqual(event);
    }
  });

  it.each([
    [null],
    [{ type: "run.finished", at: 1 }],
    [{ type: "run.finished", at: 1, seq: 1.5 }],
    [{ type: "run.failed", at: 1, seq: 1 }],
    [{ type: "text.delta", at: 1, seq: 1, messageId: 4, delta: "x" }],
    [{ type: "tool.input.completed", at: 1, seq: 1, callId: "a" }],
    [{ type: "approval.requested", at: 1, seq: 1, callId: "a", risk: "huge" }],
    [
      {
        type: "approval.resolved",
        at: 1,
        seq: 1,
        callId: "a",
        decision: "maybe",
      },
    ],
  ])("rejects %j", (value) => {
    expect(() => parseRunEvent(value)).toThrow(/^Run event/);
  });
});
