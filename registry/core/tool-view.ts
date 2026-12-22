import { formatCountdown, plural, type JsonValue } from "./format";
import type { RunSnapshot } from "./run-controller";
import {
  isOpen,
  type FailedAttempt,
  type RunState,
  type ToolCall,
  type ToolStatus,
} from "./run-state";
import type { Tone } from "./tone";

export type StatusView = { label: string; tone: Tone };

export function runStatusView(run: RunState): StatusView {
  switch (run.status.type) {
    case "idle":
      return { label: "Not started", tone: "muted" };
    case "running":
      return { label: "Running", tone: "running" };
    case "finished":
      return { label: "Finished", tone: "good" };
    case "failed":
      return { label: "Failed", tone: "bad" };
    case "cancelled":
      return { label: "Cancelled", tone: "muted" };
  }
}

/** What went wrong or why the run stopped, or null. */
export function runMessage(run: RunState): string | null {
  if (run.status.type === "failed") return run.status.error;
  if (run.status.type === "cancelled") return run.status.reason;
  return null;
}

export function toolStatusView(
  status: ToolStatus,
  now: number | null,
): StatusView {
  switch (status.type) {
    case "input":
      return { label: "Writing arguments", tone: "running" };
    case "ready":
      return { label: "Queued", tone: "muted" };
    case "awaiting-approval":
      return { label: "Needs approval", tone: "waiting" };
    case "approved":
      return { label: "Approved, starting", tone: "running" };
    case "running":
      return {
        label:
          status.current.number > 1
            ? `Running, attempt ${status.current.number}`
            : "Running",
        tone: "running",
      };
    case "retrying": {
      const left = now === null ? null : status.retryAt - now;
      return {
        label:
          left === null
            ? "Retrying soon"
            : left > 0
              ? `Retrying in ${formatCountdown(left)}`
              : "Retrying now",
        tone: "waiting",
      };
    }
    case "succeeded":
      return {
        label:
          status.failures.length > 0
            ? `Done on attempt ${status.current.number}`
            : "Done",
        tone: "good",
      };
    case "failed":
      return {
        label:
          status.failures.length > 1
            ? `Failed after ${status.failures.length} attempts`
            : "Failed",
        tone: "bad",
      };
    case "denied":
      return { label: "Denied", tone: "bad" };
    case "expired":
      return { label: "Approval expired", tone: "muted" };
    case "stopped":
      return { label: "Stopped with the run", tone: "muted" };
  }
}

export type AttemptView = {
  number: number;
  startedAt: number;
  /** Null while it runs. */
  endedAt: number | null;
  result: "running" | "failed" | "succeeded" | "stopped";
  error: string | null;
};

export function attemptsOf(status: ToolStatus): AttemptView[] {
  if (status.type === "stopped") {
    return attemptsOf(status.from).map((attempt) =>
      attempt.result === "running"
        ? { ...attempt, result: "stopped", endedAt: status.endedAt }
        : attempt,
    );
  }
  if (!("failures" in status)) return [];
  const failed = status.failures.map((failure: FailedAttempt): AttemptView => ({
    ...failure,
    result: "failed",
  }));
  if (status.type === "running") {
    failed.push({
      ...status.current,
      endedAt: null,
      result: "running",
      error: null,
    });
  } else if (status.type === "succeeded") {
    failed.push({
      ...status.current,
      endedAt: status.endedAt,
      result: "succeeded",
      error: null,
    });
  }
  return failed;
}

/** The arguments, or their raw text while the model is still writing them. */
export function inputOf(
  status: ToolStatus,
): { complete: true; value: JsonValue } | { complete: false; partial: string } {
  if (status.type === "stopped") return inputOf(status.from);
  if (status.type === "input") {
    return { complete: false, partial: status.partial };
  }
  return { complete: true, value: status.input };
}

/** From the start of the call to its end, or to now while it is open. */
export function toolDuration(
  call: ToolCall,
  now: number | null,
): number | null {
  const end = isOpen(call.status) ? now : call.status.endedAt;
  return end === null ? null : Math.max(0, end - call.startedAt);
}

export function callTitle(call: ToolCall): string {
  return call.title ?? call.name;
}

/**
 * What a screen reader should hear about a change, or null. Text deltas,
 * argument deltas and countdowns say nothing.
 */
export function announcement(
  before: RunSnapshot,
  after: RunSnapshot,
): string | null {
  const said: string[] = [];
  if (before.run.runId !== after.run.runId) return null;
  if (before.run.items !== after.run.items) {
    const known = new Map(
      before.run.items.map((item) => [
        item.kind === "tool" ? item.callId : null,
        item,
      ]),
    );
    for (const item of after.run.items) {
      if (item.kind !== "tool") continue;
      const old = known.get(item.callId);
      if (old === item) continue;
      const was = old?.kind === "tool" ? old.status.type : "input";
      if (was === item.status.type || item.status.type === "ready") continue;
      if (item.status.type === "stopped") continue;
      const { label } = toolStatusView(item.status, null);
      said.push(`${callTitle(item)}: ${label}.`);
    }
  }
  if (before.run.status.type !== after.run.status.type) {
    said.push(`Run: ${runStatusView(after.run).label}.`);
  }
  const link = after.connection.status;
  if (link !== before.connection.status) {
    if (link === "reconnecting") said.push("Connection lost. Reconnecting.");
    if (link === "live" && before.connection.status === "reconnecting") {
      said.push("Connected again.");
    }
  }
  if (said.length === 0) return null;
  // After a long replay, the last few changes are the ones that matter.
  const kept = said.slice(-3);
  const skipped = said.length - kept.length;
  return [skipped > 0 ? `${plural(skipped, "earlier update")}.` : "", ...kept]
    .join(" ")
    .trim();
}
