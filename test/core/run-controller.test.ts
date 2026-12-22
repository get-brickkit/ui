import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  RunController,
  type RunControllerOptions,
  type TraceEntry,
} from "~registry/core/run-controller";
import { emptyRun, reduceRun } from "~registry/core/run-state";
import { LOGS } from "../logs";
import { fakeTransport } from "../transport";

const events = LOGS["approved after a retry"]!;

function start(options: Partial<RunControllerOptions> = {}) {
  const transport = fakeTransport();
  const controller = new RunController({
    runId: "r",
    subscribe: transport.subscribe,
    retryDelayMs: 100,
    maxRetryDelayMs: 1000,
    gapTimeoutMs: 500,
    random: () => 1,
    ...options,
  });
  controller.start();
  return { transport, controller };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());
const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe("RunController", () => {
  it("resumes from the last event it applied", async () => {
    const { transport, controller } = start();
    await pass(0);
    expect(transport.last().afterSeq).toBe(0);
    expect(controller.getSnapshot().connection.status).toBe("connecting");
    for (const event of events.slice(0, 5)) transport.last().onEvent(event);
    expect(controller.getSnapshot().connection.status).toBe("live");

    transport.last().onError(new Error("reset"));
    expect(controller.getSnapshot().connection).toMatchObject({
      status: "reconnecting",
      reason: "error",
      message: "reset",
      attempt: 1,
    });
    expect(transport.open()).toHaveLength(0);
    await pass(100);
    expect(transport.calls).toHaveLength(2);
    expect(transport.last().afterSeq).toBe(5);
    for (const event of events.slice(5)) transport.last().onEvent(event);
    expect(controller.getSnapshot().run).toEqual(
      events.reduce(reduceRun, emptyRun("r")),
    );
    expect(controller.getSnapshot().connection.status).toBe("closed");
    expect(transport.open()).toHaveLength(0);
  });

  it("waits longer each time, up to the cap", async () => {
    const { transport, controller } = start();
    await pass(0);
    const waits: number[] = [];
    for (let round = 0; round < 6; round++) {
      transport.last().onClose();
      const { connection } = controller.getSnapshot();
      if (connection.status !== "reconnecting") throw new Error("not waiting");
      waits.push(connection.retryAt! - Date.now());
      await pass(waits.at(-1)!);
    }
    expect(waits).toEqual([100, 200, 400, 800, 1000, 1000]);
    // Progress makes the next wait short again.
    transport.last().onEvent(events[0]!);
    transport.last().onClose();
    expect(controller.getSnapshot().connection).toMatchObject({ attempt: 1 });
  });

  it("never has two streams open, and ignores the old one", async () => {
    const { transport, controller } = start();
    controller.stop();
    controller.start();
    await pass(0);
    expect(transport.calls).toHaveLength(1);
    const old = transport.last();
    controller.reconnect();
    expect(transport.calls).toHaveLength(2);
    expect(transport.open()).toHaveLength(1);
    old.onEvent(events[0]!);
    old.onError(new Error("late"));
    expect(controller.getSnapshot().run.lastSeq).toBe(0);
    expect(controller.getSnapshot().connection.status).toBe("connecting");
  });

  it("asks again for an event that never arrives", async () => {
    const { transport, controller } = start();
    await pass(0);
    transport.last().onEvent(events[0]!);
    transport.last().onEvent(events[2]!);
    await pass(300);
    // More events do not put the wait off.
    transport.last().onEvent(events[3]!);
    await pass(200);
    expect(controller.getSnapshot().connection).toMatchObject({
      status: "reconnecting",
      reason: "gap",
    });
    await pass(100);
    expect(transport.last().afterSeq).toBe(1);
    transport.last().onEvent(events[1]!);
    expect(controller.getSnapshot().run).toMatchObject({
      lastSeq: 4,
      held: [],
    });
    await pass(5000);
    expect(transport.calls).toHaveLength(2);
  });

  it("asks again for a gap that was in the stored state", async () => {
    const stored = [events[0]!, events[2]!].reduce(reduceRun, emptyRun("r"));
    const { transport } = start({ initialState: stored });
    await pass(0);
    expect(transport.last().afterSeq).toBe(1);
    await pass(600);
    expect(transport.calls).toHaveLength(2);
  });

  it("does not take the stored state of another run", async () => {
    const stored = reduceRun(emptyRun("other"), events[0]!);
    const { transport } = start({ initialState: stored });
    await pass(0);
    expect(transport.last()).toMatchObject({ runId: "r", afterSeq: 0 });
  });

  it("opens nothing for a run that is over", async () => {
    const { transport, controller } = start({
      initialState: events.reduce(reduceRun, emptyRun("r")),
    });
    await pass(0);
    expect(transport.calls).toHaveLength(0);
    expect(controller.getSnapshot().connection.status).toBe("closed");
  });

  it("copes with a transport that fails before it returns", async () => {
    let calls = 0;
    const closed = vi.fn();
    const { controller } = start({
      subscribe: ({ onError }) => {
        calls++;
        if (calls === 1) throw new Error("no socket");
        onError(new Error("refused"));
        return closed;
      },
    });
    await pass(0);
    expect(controller.getSnapshot().connection).toMatchObject({
      message: "no socket",
    });
    await pass(100);
    expect(closed).toHaveBeenCalledTimes(1);
    expect(controller.getSnapshot().connection).toMatchObject({
      message: "refused",
      attempt: 2,
    });
  });

  it("stops every timer", async () => {
    const { transport, controller } = start();
    await pass(0);
    transport.last().onError(new Error("reset"));
    controller.stop();
    await pass(10_000);
    expect(transport.calls).toHaveLength(1);
  });

  it("sends one decision, and lets a failed one be sent again", async () => {
    const sent: string[] = [];
    let fail = true;
    const { controller } = start({
      sendDecision: async ({ callId, decision }) => {
        sent.push(`${callId} ${decision}`);
        await new Promise((done) => setTimeout(done, 50));
        if (fail) throw new Error("offline");
      },
    });
    const submission = () => controller.getSnapshot().submissions.b;
    controller.decide("b", "approved");
    controller.decide("b", "approved");
    controller.decide("b", "denied");
    await pass(10);
    expect(submission()).toMatchObject({ status: "submitting" });
    await pass(50);
    expect(submission()).toMatchObject({ status: "failed", error: "offline" });
    fail = false;
    controller.decide("b", "approved");
    await pass(60);
    expect(submission()).toMatchObject({ status: "sent" });
    controller.decide("b", "approved");
    await pass(60);
    expect(sent).toEqual(["b approved", "b approved"]);
  });

  it("reports what it did with each event", async () => {
    const trace: TraceEntry[] = [];
    const { transport } = start({ onTrace: (entry) => trace.push(entry) });
    await pass(0);
    const { onEvent, onClose } = transport.last();
    for (const index of [0, 0, 2, 2, 1]) onEvent(events[index]!);
    onClose();
    expect(
      trace.map((entry) =>
        entry.type === "event"
          ? `${entry.seq} ${entry.outcome} ${entry.waitingFor} ${entry.released}`
          : entry.type,
      ),
    ).toEqual([
      "connect",
      "1 applied 2 0",
      "1 duplicate 2 0",
      "3 held 2 0",
      "3 duplicate 2 0",
      "2 applied 4 1",
      "drop",
    ]);
  });
});
