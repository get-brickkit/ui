import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { EventServer } from "@/home/event-server";
import { cells, explain, firstEvents, LAST, STORY } from "@/home/stream";
import { RunController } from "~registry/core/run-controller";
import { emptyRun, reduceRun } from "~registry/core/run-state";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

/** The section without its screen: a server, the real controller, the strip. */
async function follow() {
  const log = firstEvents(2, Date.now());
  const server = new EventServer(log);
  const copied = new Set<number>();
  let sent = log.length;
  const controller = new RunController({
    runId: "run",
    subscribe: server.subscribe,
    initialState: log.reduce(reduceRun, emptyRun("run")),
    onTrace: (entry) => {
      if (entry.type === "event" && entry.outcome === "duplicate") {
        copied.add(entry.seq);
      }
    },
    retryDelayMs: 900,
    maxRetryDelayMs: 1500,
    gapTimeoutMs: 2600,
  });
  controller.start();
  await vi.advanceTimersByTimeAsync(0);
  return {
    server,
    send: (copies: number) => {
      server.append(STORY[sent]![1], copies);
      sent++;
    },
    strip: () =>
      cells(controller.getSnapshot().run, sent, copied)
        .map((cell) => cell.is[0])
        .join(""),
    labels: () =>
      cells(controller.getSnapshot().run, sent, copied).map(
        (cell) => cell.label,
      ),
    says: () => explain(controller.getSnapshot(), sent, copied),
  };
}

test("a lost event holds back the later ones until it is asked for again", async () => {
  const { send, strip, says } = await follow();
  send(0);
  send(1);
  send(1);
  expect(strip()).toBe("aamhh" + "a".repeat(LAST - 5));
  expect(says()).toBe("Event 3 is missing. 4 and 5 wait for it.");
  await vi.advanceTimersByTimeAsync(2600);
  expect(says()).toContain("asks for it again");
  await vi.advanceTimersByTimeAsync(1500);
  send(1);
  expect(says()).toContain("applies them in order");
});

test("a copy changes nothing", async () => {
  const { send, labels, says } = await follow();
  send(2);
  expect(labels()[2]).toBe("copy ignored");
  expect(says()).toBe("Event 3 came twice. The copy changed nothing.");
});

test("after a drop the screen catches up with the server", async () => {
  const { server, send, strip, says } = await follow();
  server.drop(3000);
  send(1);
  send(1);
  expect(strip().slice(0, 4)).toBe("aamm");
  expect(says()).toBe(
    "The connection is down. The server is at event 4, and the screen kept 2.",
  );
  await vi.advanceTimersByTimeAsync(6000);
  expect(strip()).not.toContain("m");
  for (let seq = 5; seq <= LAST; seq++) send(1);
  expect(says()).toBe(
    `All ${LAST} events are here, and each was applied once.`,
  );
});
