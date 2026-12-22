/* Runs and calls that several items show, made by the real reducer. */
import type { JsonValue } from "../registry/core/format";
import type { RunEvent, RunEventBody } from "../registry/core/run-events";
import {
  emptyRun,
  findTool,
  reduceRun,
  type RunState,
  type ToolCall,
} from "../registry/core/run-state";

export const T = 1_766_400_000_000;
export const seconds = (count: number) => T + count * 1000;

export type Timed = [second: number, body: RunEventBody];
export const play = (events: Timed[]): RunState =>
  events
    .map(([second, body], index): RunEvent => ({
      seq: index + 1,
      at: seconds(second),
      ...body,
    }))
    .reduce(reduceRun, emptyRun("run_42"));

// One tool call, step by step

export const ROLLBACK: JsonValue = {
  service: "checkout",
  environment: "production",
  to: "8c1d2e0",
};
export const started: Timed[] = [
  [0, { type: "run.started", title: "Checkout errors after deploy" }],
  [
    1,
    {
      type: "tool.started",
      callId: "call_7",
      name: "deploys.rollback",
      title: "Roll back checkout",
    },
  ],
  [
    2,
    {
      type: "tool.input.delta",
      callId: "call_7",
      delta: '{"service":"checkout","environment":"produ',
    },
  ],
];
export const ready: Timed[] = [
  ...started,
  [3, { type: "tool.input.completed", callId: "call_7", input: ROLLBACK }],
];
export const asked: Timed[] = [
  ...ready,
  [
    3,
    {
      type: "approval.requested",
      callId: "call_7",
      summary: "Replaces 4f2a91c with 8c1d2e0 on all 12 instances.",
      risk: "high",
      expiresAt: seconds(123),
    },
  ],
];
export const answered = (
  decision: "approved" | "denied",
  extra: { decidedBy?: string; reason?: string } = {},
): Timed[] => [
  ...asked,
  [10, { type: "approval.resolved", callId: "call_7", decision, ...extra }],
];
export const attempt = (second: number, number: number): Timed => [
  second,
  { type: "tool.attempt.started", callId: "call_7", attempt: number },
];
export const broke = (
  second: number,
  number: number,
  retry?: number,
): Timed => [
  second,
  {
    type: "tool.attempt.failed",
    callId: "call_7",
    attempt: number,
    error: "503 Service Unavailable from deploys.internal",
    ...(retry === undefined ? {} : { retryAt: seconds(retry) }),
  },
];
export const worked = (second: number, number: number): Timed => [
  second,
  {
    type: "tool.attempt.succeeded",
    callId: "call_7",
    attempt: number,
    output: { replaced: 12, version: "8c1d2e0", failed: 0 },
  },
];
export const callAfter = (events: Timed[]): ToolCall =>
  findTool(play(events), "call_7")!;

// A whole run

export const say = (
  second: number,
  messageId: string,
  delta: string,
): Timed => [second, { type: "text.delta", messageId, delta }];
export const quick = (
  from: number,
  callId: string,
  name: string,
  title: string,
  input: JsonValue,
  output: JsonValue,
): Timed[] => [
  [from, { type: "tool.started", callId, name, title, messageId: "m1" }],
  [from + 1, { type: "tool.input.completed", callId, input }],
  [from + 1, { type: "tool.attempt.started", callId, attempt: 1 }],
  [from + 4, { type: "tool.attempt.succeeded", callId, attempt: 1, output }],
];
export const investigated: Timed[] = [
  [0, { type: "run.started", title: "Checkout errors after deploy" }],
  say(1, "m1", "Errors on checkout went up. I will read the logs "),
  say(2, "m1", "and look for a deploy at that time."),
  ...quick(
    3,
    "call_1",
    "logs.search",
    "Search the logs",
    { service: "checkout", level: "error" },
    'error checkout "PAYMENT_REGION is not set"',
  ),
  ...quick(
    7,
    "call_2",
    "deploys.list",
    "List recent deploys",
    { service: "checkout", limit: 1 },
    [{ version: "4f2a91c", at: "14:01" }],
  ),
  say(12, "m2", "Deploy 4f2a91c reads a setting that production lacks."),
  [
    14,
    {
      type: "tool.started",
      callId: "call_7",
      name: "deploys.rollback",
      title: "Roll back checkout",
      messageId: "m2",
    },
  ],
  [16, { type: "tool.input.completed", callId: "call_7", input: ROLLBACK }],
];
export const waiting: Timed[] = [
  ...investigated,
  [
    16,
    {
      type: "approval.requested",
      callId: "call_7",
      summary: "Replaces 4f2a91c with 8c1d2e0 on all 12 instances.",
      risk: "high",
      expiresAt: seconds(136),
    },
  ],
];
export const approved: Timed[] = [
  ...waiting,
  [
    24,
    {
      type: "approval.resolved",
      callId: "call_7",
      decision: "approved",
      decidedBy: "Dana",
    },
  ],
];
export const retrying: Timed[] = [
  ...approved,
  attempt(25, 1),
  broke(29, 1, 34),
];
export const rolledBack: Timed[] = [
  ...retrying,
  attempt(34, 2),
  worked(39, 2),
  say(40, "m3", "Checkout is back to normal."),
];

/** A run with an event missing: it is there, and the ones after it are held. */
export function withGap(events: Timed[], missing: number): RunState {
  return events
    .map(([second, body], index): RunEvent => ({
      seq: index + 1,
      at: seconds(second),
      ...body,
    }))
    .filter((event) => event.seq !== missing)
    .reduce(reduceRun, emptyRun("run_42"));
}
