import type { JsonValue } from "./format";

export type Risk = "low" | "medium" | "high";
export type Decision = "approved" | "denied";

export type RunEventBody =
  | { type: "run.started"; title?: string }
  | { type: "run.finished" }
  | { type: "run.failed"; error: string }
  | { type: "run.cancelled"; reason?: string }
  /** Appends to the assistant message `messageId`, creating it if needed. */
  | { type: "text.delta"; messageId: string; delta: string }
  /** `messageId` or `parentCallId` says which step the call belongs to. */
  | {
      type: "tool.started";
      callId: string;
      name: string;
      title?: string;
      messageId?: string;
      parentCallId?: string;
    }
  /** The next piece of the arguments' JSON text, as the model writes it. */
  | { type: "tool.input.delta"; callId: string; delta: string }
  | { type: "tool.input.completed"; callId: string; input: JsonValue }
  | {
      type: "approval.requested";
      callId: string;
      /** What the call will do, in words a person can check. */
      summary?: string;
      risk?: Risk;
      /** Epoch milliseconds. */
      expiresAt?: number;
    }
  | {
      type: "approval.resolved";
      callId: string;
      decision: Decision;
      decidedBy?: string;
      reason?: string;
    }
  | { type: "approval.expired"; callId: string }
  | { type: "tool.attempt.started"; callId: string; attempt: number }
  | {
      type: "tool.attempt.failed";
      callId: string;
      attempt: number;
      error: string;
      /** Epoch milliseconds of the next attempt. Leave it out when there is none. */
      retryAt?: number;
    }
  | {
      type: "tool.attempt.succeeded";
      callId: string;
      attempt: number;
      output: JsonValue;
    };

/**
 * One thing that happened in a run. `seq` starts at 1 and grows by exactly 1,
 * which is how a missing event is noticed. `at` is epoch milliseconds.
 */
export type RunEvent = { seq: number; at: number } & RunEventBody;

type Kind = "string" | "number" | "json" | "string?" | "number?";

const FIELDS: Readonly<
  Record<RunEventBody["type"], Readonly<Record<string, Kind>>>
> = {
  "run.started": { title: "string?" },
  "run.finished": {},
  "run.failed": { error: "string" },
  "run.cancelled": { reason: "string?" },
  "text.delta": { messageId: "string", delta: "string" },
  "tool.started": {
    callId: "string",
    name: "string",
    title: "string?",
    messageId: "string?",
    parentCallId: "string?",
  },
  "tool.input.delta": { callId: "string", delta: "string" },
  "tool.input.completed": { callId: "string", input: "json" },
  "approval.requested": {
    callId: "string",
    summary: "string?",
    risk: "string?",
    expiresAt: "number?",
  },
  "approval.resolved": {
    callId: "string",
    decision: "string",
    decidedBy: "string?",
    reason: "string?",
  },
  "approval.expired": { callId: "string" },
  "tool.attempt.started": { callId: "string", attempt: "number" },
  "tool.attempt.failed": {
    callId: "string",
    attempt: "number",
    error: "string",
    retryAt: "number?",
  },
  "tool.attempt.succeeded": {
    callId: "string",
    attempt: "number",
    output: "json",
  },
};

/**
 * Checks an event that came over the network, and throws a readable error when
 * a field is missing or has the wrong type. An event of a type this version
 * does not know passes, so a newer server does not leave a gap in `seq`.
 */
export function parseRunEvent(value: unknown): RunEvent {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Run event is not an object.");
  }
  const event = value as Record<string, unknown>;
  if (!Number.isSafeInteger(event.seq) || (event.seq as number) < 1) {
    throw new Error("Run event has no whole-number seq of 1 or more.");
  }
  if (typeof event.at !== "number" || typeof event.type !== "string") {
    throw new Error(`Run event ${String(event.seq)} has no time or type.`);
  }
  const fields = Object.hasOwn(FIELDS, event.type)
    ? FIELDS[event.type as RunEventBody["type"]]
    : {};
  for (const [name, kind] of Object.entries(fields)) {
    const field = event[name];
    const wanted = kind.replace("?", "");
    const ok =
      field === undefined
        ? kind.endsWith("?")
        : wanted === "json" || typeof field === wanted;
    if (!ok) {
      throw new Error(`Run event ${String(event.seq)} has a bad ${name}.`);
    }
  }
  const choices =
    event.type === "approval.resolved"
      ? { decision: ["approved", "denied"] }
      : event.type === "approval.requested"
        ? { risk: [undefined, "low", "medium", "high"] }
        : {};
  for (const [name, allowed] of Object.entries(choices)) {
    if (!allowed.includes(event[name] as string)) {
      throw new Error(`Run event ${String(event.seq)} has a bad ${name}.`);
    }
  }
  return value as RunEvent;
}
