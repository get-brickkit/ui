import { act, cleanup, renderHook } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emptyRun, reduceRun } from "~registry/core/run-state";
import {
  useAgentRun,
  type UseAgentRunOptions,
} from "~registry/react/use-agent-run";
import { LOGS } from "../logs";
import { fakeTransport } from "../transport";

const events = LOGS["approved after a retry"]!;

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

function render(extra: Partial<UseAgentRunOptions> = {}) {
  const transport = fakeTransport();
  const initialProps: UseAgentRunOptions = {
    runId: "r",
    subscribe: transport.subscribe,
    retryDelayMs: 100,
    gapTimeoutMs: 500,
    ...extra,
  };
  const hook = renderHook(useAgentRun, { wrapper: StrictMode, initialProps });
  return { transport, ...hook };
}

describe("useAgentRun", () => {
  it("opens one stream in StrictMode", async () => {
    const { transport, unmount } = render();
    await pass(0);
    expect(transport.calls).toHaveLength(1);
    unmount();
    expect(transport.open()).toHaveLength(0);
  });

  it("asks for what comes after the last event when it connects again", async () => {
    const { transport, result } = render();
    await pass(0);
    act(() => {
      for (const event of events.slice(0, 6)) transport.last().onEvent(event);
      transport.last().onClose();
    });
    expect(result.current.connection.status).toBe("reconnecting");
    await pass(100);
    expect(transport.open()).toHaveLength(1);
    expect(transport.last().afterSeq).toBe(6);
    act(() => {
      for (const event of events.slice(6)) transport.last().onEvent(event);
    });
    expect(result.current.run).toEqual(events.reduce(reduceRun, emptyRun("r")));
  });

  it("goes on from a state that was stored in the middle of a call", async () => {
    const stored = JSON.parse(
      JSON.stringify(events.slice(0, 8).reduce(reduceRun, emptyRun("r"))),
    );
    const { transport, result } = render({ initialState: stored });
    expect(result.current.run).toEqual(stored);
    await pass(0);
    expect(transport.last().afterSeq).toBe(8);
  });

  it("leaves the old run behind when runId changes", async () => {
    const { transport, result, rerender } = render();
    await pass(0);
    const old = transport.last();
    act(() => old.onEvent(events[0]!));
    rerender({ runId: "other", subscribe: transport.subscribe });
    expect(result.current.run).toEqual(emptyRun("other"));
    await pass(0);
    expect(old.open).toBe(false);
    expect(transport.open()).toHaveLength(1);
    expect(transport.last()).toMatchObject({ runId: "other", afterSeq: 0 });
    act(() => old.onEvent(events[1]!));
    expect(result.current.run.lastSeq).toBe(0);
  });

  it("asks again when a gap is not filled in time", async () => {
    const { transport, result } = render();
    await pass(0);
    act(() => {
      transport.last().onEvent(events[0]!);
      transport.last().onEvent(events[2]!);
    });
    expect(result.current.run.held).toHaveLength(1);
    await pass(500);
    expect(result.current.connection).toMatchObject({ reason: "gap" });
    await pass(100);
    expect(transport.last().afterSeq).toBe(1);
  });

  it("does not connect again for a new function", async () => {
    const { transport, rerender } = render();
    await pass(0);
    const next = vi.fn(transport.subscribe);
    rerender({ runId: "r", subscribe: next, retryDelayMs: 100 });
    await pass(0);
    expect(transport.calls).toHaveLength(1);
    act(() => transport.last().onClose());
    await pass(1000);
    expect(next).toHaveBeenCalledTimes(1);
  });
});
