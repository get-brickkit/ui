import { errorMessage, formatCountdown, formatDuration } from "./format";
import type { Decision, Risk } from "./run-events";
import {
  pendingApprovals,
  type DecidedApproval,
  type PendingApproval,
  type RunState,
  type ToolCall,
  type ToolStatus,
} from "./run-state";
import type { Tone } from "./tone";

/**
 * How far this browser's own decision has got. It never says what was decided:
 * only the run's events do that.
 */
export type Submission =
  | { status: "idle" }
  | { status: "submitting"; decision: Decision; reason: string }
  /** The server took it. The event that confirms it has not arrived yet. */
  | { status: "sent"; decision: Decision; reason: string }
  | { status: "failed"; decision: Decision; reason: string; error: string };

export const IDLE: Submission = { status: "idle" };

export type SendDecision = (args: {
  callId: string;
  decision: Decision;
  reason: string;
}) => Promise<unknown>;

/**
 * Sends approval decisions, one per call. While one is on its way, or after it
 * was accepted, asking again does nothing, so a double click sends one.
 */
export class ApprovalSubmitter {
  readonly #listeners = new Set<() => void>();
  #submissions: Readonly<Record<string, Submission>> = Object.create(null);
  #send: SendDecision;

  constructor(send: SendDecision) {
    this.#send = send;
  }

  /** Swaps the callback without losing what is in flight. */
  setSend(send: SendDecision): void {
    this.#send = send;
  }

  readonly getSnapshot = (): Readonly<Record<string, Submission>> =>
    this.#submissions;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  readonly submit = (callId: string, decision: Decision, reason = ""): void => {
    const now = this.#submissions[callId]?.status;
    if (now === "submitting" || now === "sent") return;
    const what = { decision, reason: reason.trim() };
    this.#set(callId, { status: "submitting", ...what });
    // `then` also turns a synchronous throw into a rejection.
    Promise.resolve({ callId, ...what })
      .then((args) => this.#send(args))
      .then(
        () => this.#set(callId, { status: "sent", ...what }),
        (error: unknown) =>
          this.#set(callId, {
            status: "failed",
            ...what,
            error: errorMessage(error),
          }),
      );
  };

  #set(callId: string, submission: Submission): void {
    const next: Record<string, Submission> = Object.create(null);
    this.#submissions = Object.assign(next, this.#submissions, {
      [callId]: submission,
    });
    for (const listener of this.#listeners) listener();
  }
}

export type ApprovalOutcome =
  | "pending"
  | "approved"
  | "denied"
  | "expired"
  | "stopped";

export type Approval = {
  outcome: ApprovalOutcome;
  request: PendingApproval;
  decided: DecidedApproval | null;
};

/** The approval of a call, or null when it never asked for one. */
export function approvalOf(status: ToolStatus): Approval | null {
  switch (status.type) {
    case "awaiting-approval":
      return { outcome: "pending", request: status.approval, decided: null };
    case "expired":
      return { outcome: "expired", request: status.approval, decided: null };
    case "denied":
      return {
        outcome: "denied",
        request: status.approval,
        decided: status.approval,
      };
    case "stopped": {
      const from = approvalOf(status.from);
      return from?.outcome === "pending"
        ? { ...from, outcome: "stopped" }
        : from;
    }
    case "input":
    case "ready":
      return null;
    default:
      return status.approval
        ? {
            outcome: "approved",
            request: status.approval,
            decided: status.approval,
          }
        : null;
  }
}

/** True when the outcome is not one this browser asked for. A request that failed here can still have reached the server. */
export function decidedElsewhere(
  approval: Approval,
  submission: Submission,
): boolean {
  if (approval.outcome !== "approved" && approval.outcome !== "denied") {
    return false;
  }
  return (
    submission.status === "idle" || submission.decision !== approval.outcome
  );
}

/** Adds the calls that are pending now to those seen pending so far. */
export function watchPending(
  watched: ReadonlySet<string>,
  run: RunState,
): ReadonlySet<string> {
  const added = pendingApprovals(run).filter(
    (call) => !watched.has(call.callId),
  );
  return added.length === 0
    ? watched
    : new Set([...watched, ...added.map((call) => call.callId)]);
}

/**
 * The approvals to keep in view: every pending call, and the record of each
 * one that was settled while it was on screen, until it is dismissed.
 */
export function approvalsInView(args: {
  run: RunState;
  watched: ReadonlySet<string>;
  dismissed: ReadonlySet<string>;
}): { pending: ToolCall[]; settled: ToolCall[] } {
  const { run, watched, dismissed } = args;
  return {
    pending: pendingApprovals(run),
    settled: run.items.filter(
      (item): item is ToolCall =>
        item.kind === "tool" &&
        item.status.type !== "awaiting-approval" &&
        watched.has(item.callId) &&
        !dismissed.has(item.callId),
    ),
  };
}

export type ApprovalView = {
  /** What to call the state, in the badge and to screen readers. */
  label: string;
  tone: Tone;
  risk: Risk;
  /** Why it was approved or denied, if the person said. */
  reason: string | null;
  /** One sentence about the state. There always is one while it is open. */
  message: string | null;
  error: string | null;
  /** Whether the buttons are there. Only while the server says it is pending. */
  open: boolean;
  /** Whether a decision is on its way or waits for its event. */
  busy: Decision | null;
  /** The button to press again after a failure. */
  retry: Decision | null;
  /** Milliseconds left, or null when there is no limit or the time is not known yet. */
  remaining: number | null;
};

/** How long the call waited for its answer. */
export function waitedFor(approval: Approval): string | null {
  return approval.decided
    ? `after ${formatDuration(approval.decided.decidedAt - approval.request.requestedAt)}`
    : null;
}

export const RISK_LABEL: Record<Risk, string> = {
  low: "Low risk",
  medium: "Medium risk",
  high: "High risk",
};

const VERB: Record<Decision, string> = {
  approved: "approved",
  denied: "denied",
};

/**
 * What an approval card shows. Everything about the outcome comes from the
 * run's events; the local submission only says what this browser is doing.
 *
 * `watched` is true when the card was on screen while the call was pending.
 */
export function approvalView(args: {
  call: ToolCall;
  submission: Submission;
  now: number | null;
  watched: boolean;
}): ApprovalView | null {
  const { submission, now, watched } = args;
  const approval = approvalOf(args.call.status);
  if (!approval) return null;

  const { outcome, request, decided } = approval;
  const base = {
    risk: request.risk,
    reason: decided?.reason ?? null,
    message: null,
    error: null,
    open: false,
    busy: null,
    retry: null,
    remaining: null,
  } as const;

  if (outcome === "expired") {
    return {
      ...base,
      label: "Expired",
      tone: "muted",
      message: "Nobody decided in time, so the call did not run.",
    };
  }
  if (outcome === "stopped") {
    return {
      ...base,
      label: "Not needed",
      tone: "muted",
      message: "The run ended before anyone decided.",
    };
  }
  if (outcome === "approved" || outcome === "denied") {
    const verb = VERB[outcome];
    const label = outcome === "approved" ? "Approved" : "Denied";
    const tone = outcome === "approved" ? "good" : "bad";
    const elsewhere = watched && decidedElsewhere(approval, submission);
    const who = decided?.decidedBy ?? (elsewhere ? "Someone else" : null);
    const crossed = elsewhere && submission.status !== "idle";
    return {
      ...base,
      label,
      tone,
      message: elsewhere
        ? crossed
          ? `${who} ${verb} this before your answer arrived.`
          : `${who} ${verb} this while you were looking.`
        : who
          ? `${label} by ${who}.`
          : null,
    };
  }

  const remaining =
    request.expiresAt === null || now === null ? null : request.expiresAt - now;
  const busy =
    submission.status === "submitting" || submission.status === "sent"
      ? submission.decision
      : null;
  const sending = busy === "approved" ? "approval" : "denial";
  return {
    ...base,
    label: "Needs approval",
    tone: "waiting",
    open: true,
    busy,
    remaining,
    retry: submission.status === "failed" ? submission.decision : null,
    error:
      submission.status === "failed"
        ? `Your answer was not sent. ${submission.error}`
        : null,
    message:
      submission.status === "submitting"
        ? `Sending your ${sending}.`
        : submission.status === "sent"
          ? `Your ${sending} was sent. Waiting for the run to confirm it.`
          : request.expiresAt === null
            ? "Waiting for an answer."
            : remaining === null
              ? "Has a time limit."
              : remaining > 0
                ? `Expires in ${formatCountdown(remaining)}.`
                : "The time limit has passed. The server decides whether an answer still counts.",
  };
}
