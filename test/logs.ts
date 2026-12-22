import type { RunEvent, RunEventBody } from "~registry/core/run-events";

export const T0 = 1_750_000_000_000;

/** Numbers events from 1 and puts them 100 ms apart. */
export function log(...bodies: RunEventBody[]): RunEvent[] {
  return bodies.map((body, index) => ({
    seq: index + 1,
    at: T0 + index * 100,
    ...body,
  }));
}

const call = (callId: string, name = "files.read"): RunEventBody[] => [
  { type: "tool.started", callId, name },
  { type: "tool.input.delta", callId, delta: '{"path":' },
  { type: "tool.input.delta", callId, delta: '"a.txt"}' },
  { type: "tool.input.completed", callId, input: { path: "a.txt" } },
];

const attempt = (callId: string, attempt: number): RunEventBody => ({
  type: "tool.attempt.started",
  callId,
  attempt,
});

export const LOGS: Record<string, RunEvent[]> = {
  "approved after a retry": log(
    { type: "run.started", title: "Deploy" },
    { type: "text.delta", messageId: "m1", delta: "Reading " },
    { type: "text.delta", messageId: "m1", delta: "the file." },
    ...call("a"),
    attempt("a", 1),
    {
      type: "tool.attempt.failed",
      callId: "a",
      attempt: 1,
      error: "timeout",
      retryAt: T0 + 5000,
    },
    attempt("a", 2),
    {
      type: "tool.attempt.succeeded",
      callId: "a",
      attempt: 2,
      output: { lines: 3 },
    },
    ...call("b", "deploy"),
    {
      type: "approval.requested",
      callId: "b",
      risk: "high",
      summary: "Deploys to production",
      expiresAt: T0 + 60_000,
    },
    {
      type: "approval.resolved",
      callId: "b",
      decision: "approved",
      decidedBy: "Dana",
    },
    attempt("b", 1),
    { type: "tool.attempt.succeeded", callId: "b", attempt: 1, output: "ok" },
    { type: "text.delta", messageId: "m2", delta: "Done." },
    { type: "run.finished" },
  ),
  "two calls at once, one denied": log(
    { type: "run.started" },
    ...call("a"),
    ...call("b"),
    { type: "approval.requested", callId: "a" },
    attempt("b", 1),
    {
      type: "approval.resolved",
      callId: "a",
      decision: "denied",
      reason: "Not today",
    },
    { type: "tool.attempt.failed", callId: "b", attempt: 1, error: "gone" },
    { type: "run.failed", error: "Nothing left to try." },
  ),
  "cancelled with calls open": log(
    { type: "run.started" },
    ...call("a"),
    { type: "approval.requested", callId: "a", expiresAt: T0 + 900 },
    { type: "approval.expired", callId: "a" },
    ...call("b"),
    attempt("b", 1),
    { type: "tool.started", callId: "c", name: "search", parentCallId: "b" },
    { type: "tool.input.delta", callId: "c", delta: '{"q":"hal' },
    { type: "run.cancelled", reason: "Stopped by hand" },
  ),
  "still running": log({ type: "run.started" }, ...call("a"), attempt("a", 1), {
    type: "tool.attempt.failed",
    callId: "a",
    attempt: 1,
    error: "503",
    retryAt: T0 + 9000,
  }),
};
