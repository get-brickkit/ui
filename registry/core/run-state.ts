import type { JsonValue } from "./format";
import { parsePartialJson } from "./partial-json";
import type { Risk, RunEvent, RunEventBody } from "./run-events";

export type PendingApproval = {
  requestedAt: number;
  summary: string | null;
  risk: Risk;
  expiresAt: number | null;
};
export type DecidedApproval = PendingApproval & {
  decidedAt: number;
  decidedBy: string | null;
  reason: string | null;
};

export type FailedAttempt = {
  number: number;
  startedAt: number;
  endedAt: number;
  error: string;
};
type CurrentAttempt = { number: number; startedAt: number };

/** A tool call that can still change. */
export type OpenToolStatus =
  /** The model is still writing the arguments. */
  | { type: "input"; partial: string }
  | { type: "ready"; input: JsonValue }
  | { type: "awaiting-approval"; input: JsonValue; approval: PendingApproval }
  | { type: "approved"; input: JsonValue; approval: DecidedApproval }
  | {
      type: "running";
      input: JsonValue;
      approval: DecidedApproval | null;
      failures: FailedAttempt[];
      current: CurrentAttempt;
    }
  | {
      type: "retrying";
      input: JsonValue;
      approval: DecidedApproval | null;
      failures: FailedAttempt[];
      retryAt: number;
    };

/** A tool call nothing will happen to any more. */
export type ClosedToolStatus =
  | {
      type: "succeeded";
      input: JsonValue;
      approval: DecidedApproval | null;
      failures: FailedAttempt[];
      current: CurrentAttempt;
      output: JsonValue;
      endedAt: number;
    }
  | {
      type: "failed";
      input: JsonValue;
      approval: DecidedApproval | null;
      failures: FailedAttempt[];
      endedAt: number;
    }
  | {
      type: "denied";
      input: JsonValue;
      approval: DecidedApproval;
      endedAt: number;
    }
  | {
      type: "expired";
      input: JsonValue;
      approval: PendingApproval;
      endedAt: number;
    }
  /** The run ended first. `from` is where the call had got to. */
  | { type: "stopped"; from: OpenToolStatus; endedAt: number };

export type ToolStatus = OpenToolStatus | ClosedToolStatus;

export type ToolCall = {
  kind: "tool";
  callId: string;
  name: string;
  title: string | null;
  messageId: string | null;
  parentCallId: string | null;
  startedAt: number;
  status: ToolStatus;
};

export type RunMessage = {
  kind: "message";
  messageId: string;
  text: string;
  startedAt: number;
  updatedAt: number;
};

export type RunItem = RunMessage | ToolCall;

export type RunStatus =
  | { type: "idle" }
  | { type: "running" }
  | { type: "finished"; endedAt: number }
  | { type: "failed"; endedAt: number; error: string }
  | { type: "cancelled"; endedAt: number; reason: string | null };

/** Everything known about a run. Plain JSON: store it, send it, resume from it. */
export type RunState = {
  runId: string;
  title: string | null;
  status: RunStatus;
  startedAt: number | null;
  /** When the last event applied happened. */
  updatedAt: number | null;
  /** The last event applied. Resume from here. */
  lastSeq: number;
  /**
   * Events that arrived ahead of a missing one, in order. While this is not
   * empty the state is waiting for `lastSeq + 1`.
   */
  held: RunEvent[];
  /** Messages and tool calls, in the order they started. */
  items: RunItem[];
};

export function emptyRun(runId: string): RunState {
  return {
    runId,
    title: null,
    status: { type: "idle" },
    startedAt: null,
    updatedAt: null,
    lastSeq: 0,
    held: [],
    items: [],
  };
}

export function isRunOver(state: RunState): boolean {
  return state.status.type !== "idle" && state.status.type !== "running";
}

/**
 * Adds one event. An event that was already applied or is already held changes
 * nothing, and one that skips ahead is held until the events before it arrive,
 * so any order and any number of copies end in the same state.
 */
export function reduceRun(state: RunState, event: RunEvent): RunState {
  const { seq } = event;
  if (!Number.isSafeInteger(seq) || seq <= state.lastSeq) return state;

  if (seq > state.lastSeq + 1) {
    const index = state.held.findIndex((other) => other.seq >= seq);
    if (index >= 0 && state.held[index]!.seq === seq) return state;
    const held =
      index < 0
        ? [...state.held, event]
        : state.held.toSpliced(index, 0, event);
    return { ...state, held };
  }

  let next = step(state, event);
  let used = 0;
  for (const waiting of next.held) {
    if (waiting.seq > next.lastSeq + 1) break;
    used++;
    if (waiting.seq === next.lastSeq + 1) {
      next = step(next, waiting);
    }
  }
  return used === 0 ? next : { ...next, held: next.held.slice(used) };
}

function step(state: RunState, event: RunEvent): RunState {
  return {
    ...applyEvent(state, event),
    lastSeq: event.seq,
    updatedAt: event.at,
  };
}

/** Applies an event that is next in line. One that makes no sense here changes nothing. */
function applyEvent(state: RunState, event: RunEvent): RunState {
  if (isRunOver(state)) return state;
  switch (event.type) {
    case "run.started":
      if (state.status.type !== "idle") return state;
      return {
        ...state,
        title: event.title ?? null,
        status: { type: "running" },
        startedAt: event.at,
      };
    case "run.finished":
      return endRun(state, { type: "finished", endedAt: event.at });
    case "run.failed":
      return endRun(state, {
        type: "failed",
        endedAt: event.at,
        error: event.error,
      });
    case "run.cancelled":
      return endRun(state, {
        type: "cancelled",
        endedAt: event.at,
        reason: event.reason ?? null,
      });
    case "text.delta":
      return addText(state, event);
    case "tool.started": {
      if (findTool(state, event.callId)) return state;
      const call: ToolCall = {
        kind: "tool",
        callId: event.callId,
        name: event.name,
        title: event.title ?? null,
        messageId: event.messageId ?? null,
        parentCallId: event.parentCallId ?? null,
        startedAt: event.at,
        status: { type: "input", partial: "" },
      };
      return { ...state, items: [...state.items, call] };
    }
    case "tool.input.delta":
    case "tool.input.completed":
    case "approval.requested":
    case "approval.resolved":
    case "approval.expired":
    case "tool.attempt.started":
    case "tool.attempt.failed":
    case "tool.attempt.succeeded": {
      const index = state.items.findLastIndex(
        (item) => item.kind === "tool" && item.callId === event.callId,
      );
      const call = state.items[index];
      if (call?.kind !== "tool") return state;
      const status = nextStatus(call.status, event);
      if (status === call.status) return state;
      return { ...state, items: state.items.with(index, { ...call, status }) };
    }
    default:
      // From a newer server. It has been counted, and nothing else changes.
      return state;
  }
}

function addText(
  state: RunState,
  event: Extract<RunEventBody, { type: "text.delta" }> & { at: number },
): RunState {
  const index = state.items.findLastIndex(
    (item) => item.kind === "message" && item.messageId === event.messageId,
  );
  const message = state.items[index];
  if (message?.kind !== "message") {
    const added: RunMessage = {
      kind: "message",
      messageId: event.messageId,
      text: event.delta,
      startedAt: event.at,
      updatedAt: event.at,
    };
    return { ...state, items: [...state.items, added] };
  }
  return {
    ...state,
    items: state.items.with(index, {
      ...message,
      text: message.text + event.delta,
      updatedAt: event.at,
    }),
  };
}

function endRun(
  state: RunState,
  status: Extract<RunStatus, { endedAt: number }>,
): RunState {
  return {
    ...state,
    status,
    items: state.items.map((item) =>
      item.kind === "tool" && isOpen(item.status)
        ? {
            ...item,
            status: {
              type: "stopped",
              from: item.status,
              endedAt: status.endedAt,
            },
          }
        : item,
    ),
  };
}

type ToolEvent = Extract<RunEventBody, { callId: string }> & { at: number };

/** The transitions of a tool call. Returns the same object when there is none. */
function nextStatus(status: ToolStatus, event: ToolEvent): ToolStatus {
  if (!isOpen(status)) return status;
  switch (event.type) {
    case "tool.input.delta":
      return status.type === "input"
        ? { type: "input", partial: status.partial + event.delta }
        : status;
    case "tool.input.completed":
      return status.type === "input"
        ? { type: "ready", input: event.input }
        : status;
    case "approval.requested":
      if (status.type !== "input" && status.type !== "ready") return status;
      return {
        type: "awaiting-approval",
        input: settledInput(status),
        approval: {
          requestedAt: event.at,
          summary: event.summary ?? null,
          risk: event.risk ?? "medium",
          expiresAt: event.expiresAt ?? null,
        },
      };
    case "approval.resolved": {
      if (status.type !== "awaiting-approval") return status;
      const approval: DecidedApproval = {
        ...status.approval,
        decidedAt: event.at,
        decidedBy: event.decidedBy ?? null,
        reason: event.reason ?? null,
      };
      return event.decision === "approved"
        ? { type: "approved", input: status.input, approval }
        : { type: "denied", input: status.input, approval, endedAt: event.at };
    }
    case "approval.expired":
      return status.type === "awaiting-approval"
        ? { ...status, type: "expired", endedAt: event.at }
        : status;
    case "tool.attempt.started": {
      const current = { number: event.attempt, startedAt: event.at };
      switch (status.type) {
        case "input":
        case "ready":
          return {
            type: "running",
            input: settledInput(status),
            approval: null,
            failures: [],
            current,
          };
        case "approved":
          return {
            type: "running",
            input: status.input,
            approval: status.approval,
            failures: [],
            current,
          };
        case "retrying": {
          const { input, approval, failures } = status;
          return { type: "running", input, approval, failures, current };
        }
        default:
          return status;
      }
    }
    case "tool.attempt.failed": {
      if (status.type !== "running") return status;
      const { input, approval, current } = status;
      const failures = [
        ...status.failures,
        { ...current, endedAt: event.at, error: event.error },
      ];
      return event.retryAt === undefined
        ? { type: "failed", input, approval, failures, endedAt: event.at }
        : {
            type: "retrying",
            input,
            approval,
            failures,
            retryAt: event.retryAt,
          };
    }
    case "tool.attempt.succeeded":
      return status.type === "running"
        ? {
            ...status,
            type: "succeeded",
            output: event.output,
            endedAt: event.at,
          }
        : status;
    default:
      return status;
  }
}

/** The arguments of a call whose server skipped `tool.input.completed`. */
function settledInput(
  status: Extract<ToolStatus, { type: "input" | "ready" }>,
): JsonValue {
  if (status.type === "ready") return status.input;
  const { value, complete } = parsePartialJson(status.partial);
  return complete && value !== undefined ? value : status.partial;
}

export function isOpen(status: ToolStatus): status is OpenToolStatus {
  return !("endedAt" in status);
}

export function findTool(
  state: RunState,
  callId: string,
): ToolCall | undefined {
  return state.items.findLast(
    (item): item is ToolCall => item.kind === "tool" && item.callId === callId,
  );
}

/** The calls waiting for a person, oldest first. */
export function pendingApprovals(state: RunState): ToolCall[] {
  return state.items.filter(
    (item): item is ToolCall =>
      item.kind === "tool" && item.status.type === "awaiting-approval",
  );
}
