"use client";

import { Check, LoaderCircle, TriangleAlert, X } from "lucide-react";
import { useId, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  approvalOf,
  ApprovalSubmitter,
  approvalView,
  IDLE,
  RISK_LABEL,
  waitedFor,
  type SendDecision,
  type Submission,
} from "../core/approval";
import { approvalClass } from "../core/approval-styles";
import { formatClock, revealHidden } from "../core/format";
import type { Decision } from "../core/run-events";
import type { ToolCall } from "../core/run-state";
import { cx, SPIN } from "../core/styles";
import { callTitle, inputOf } from "../core/tool-view";
import { Button } from "./button";
import { Input } from "./input";
import { Status } from "./status";
import { ArgumentList } from "./text-block";
import { useInBrowser, useNow } from "./use-now";

export type ApprovalCardProps = {
  /** The call to decide on. A call that never asked shows nothing. */
  call: ToolCall;
  /**
   * Sends the decision. Without `submission`, return a promise: the card then
   * tracks it, sends one decision however often it is clicked, and offers to
   * try again when the promise rejects.
   */
  onDecide: (decision: Decision, reason: string) => unknown;
  /** Where this browser's decision has got to, from `useAgentRun`. */
  submission?: Submission | undefined;
  /**
   * Whether somebody had this open while it was pending. The card works it out
   * by itself. Set it when you keep decided cards on screen.
   */
  watched?: boolean | undefined;
  /** Replaces the clock, for tests and still previews. */
  now?: number | undefined;
};

/** A tool call that waits for a person. The outcome always comes from `call`. */
export function ApprovalCard({
  call,
  onDecide,
  submission: given,
  watched,
  now: fixedNow,
}: ApprovalCardProps) {
  const headingId = useId();
  const { callId } = call;
  // By call, so what was typed for one never goes out with another.
  const [reasons, setReasons] = useState<ReadonlyMap<string, string>>(
    new Map(),
  );
  const reason = reasons.get(callId) ?? "";
  const own = useSubmissions(async (args) =>
    onDecide(args.decision, args.reason),
  );
  const submission = given ?? own.submissions[callId] ?? IDLE;
  const decide = (decision: Decision) =>
    given
      ? onDecide(decision, reason.trim())
      : own.submit(callId, decision, reason);

  const approval = approvalOf(call.status);
  const pending = approval?.outcome === "pending";
  const [seen, setSeen] = useState(pending ? callId : null);
  if (pending && seen !== callId) setSeen(callId);

  const now = useNow(pending, fixedNow);
  const view = approvalView({
    call,
    submission,
    now,
    watched: watched ?? seen === callId,
  });
  if (!approval || !view) return null;

  const { request } = approval;
  const input = inputOf(call.status);
  const busy = view.busy !== null;
  return (
    <section
      aria-labelledby={headingId}
      data-brick="approval-card"
      data-outcome={approval.outcome}
      className={cx(approvalClass.root, view.open && approvalClass.open)}
    >
      <div className={approvalClass.header}>
        <h3 id={headingId} dir="auto" className={approvalClass.title}>
          {revealHidden(callTitle(call))}
        </h3>
        <Status tone={view.tone} label={view.label} />
        <span
          className={cx(
            approvalClass.risk,
            view.risk === "high"
              ? approvalClass.highRisk
              : approvalClass.otherRisk,
          )}
        >
          {view.risk === "high" ? <TriangleAlert aria-hidden="true" /> : null}
          {RISK_LABEL[view.risk]}
        </span>
        <span className={approvalClass.name}>{revealHidden(call.name)}</span>
      </div>
      {request.summary ? (
        <p dir="auto" className={approvalClass.summary}>
          {revealHidden(request.summary)}
        </p>
      ) : null}
      <ArgumentList
        className={approvalClass.arguments}
        {...(input.complete
          ? { value: input.value }
          : { partial: input.partial })}
      />
      {view.reason ? (
        <p className={approvalClass.summary}>
          Reason: {revealHidden(view.reason)}
        </p>
      ) : null}
      {view.open ? (
        <div className={approvalClass.actions}>
          <Input
            className={approvalClass.reason}
            aria-label="Reason (optional)"
            placeholder="Reason (optional)"
            value={reason}
            readOnly={busy}
            onValueChange={(typed) =>
              setReasons(new Map(reasons).set(callId, typed))
            }
          />
          <Button
            size="md"
            className={approvalClass.decision}
            disabled={busy}
            focusableWhenDisabled
            onClick={() => void decide("denied")}
          >
            {view.busy === "denied" ? (
              <LoaderCircle aria-hidden="true" className={SPIN} />
            ) : (
              <X aria-hidden="true" />
            )}
            {view.retry === "denied" ? "Send denial again" : "Deny"}
          </Button>
          <Button
            size="md"
            variant="primary"
            className={approvalClass.decision}
            disabled={busy}
            focusableWhenDisabled
            onClick={() => void decide("approved")}
          >
            {view.busy === "approved" ? (
              <LoaderCircle aria-hidden="true" className={SPIN} />
            ) : (
              <Check aria-hidden="true" />
            )}
            {view.retry === "approved" ? "Send approval again" : "Approve"}
          </Button>
        </div>
      ) : null}
      {view.error || view.message ? (
        <p
          // The countdown is in here, so it is read when asked for, not aloud.
          role={view.error ? "alert" : undefined}
          className={cx(
            approvalClass.message,
            view.error ? approvalClass.error : approvalClass.calm,
          )}
        >
          {revealHidden(view.error ?? view.message ?? "")}
          <DecidedAt call={call} />
        </p>
      ) : null}
    </section>
  );
}

export type ApprovalRecordProps = {
  /** A call whose approval is settled. A pending one shows nothing. */
  call: ToolCall;
  /** Where this browser's decision has got to, from `useAgentRun`. */
  submission?: Submission | undefined;
  /** A button at the end, to put the record away. */
  action?: ReactNode;
};

/** One line that says who decided and when, for after the card has gone. */
export function ApprovalRecord({
  call,
  submission = IDLE,
  action,
}: ApprovalRecordProps) {
  const view = approvalView({ call, submission, now: null, watched: true });
  if (!view || view.open) return null;
  return (
    <p data-brick="approval-record" className={approvalClass.record}>
      <span className="flex h-5 items-center">
        <Status tone={view.tone} label={view.label} iconOnly />
      </span>
      <span className={approvalClass.recordText}>
        {revealHidden(callTitle(call))}
        {". "}
        {revealHidden(view.message ?? `${view.label}.`)}
        {view.reason ? ` Reason: ${revealHidden(view.reason)}` : null}
        <DecidedAt call={call} />
      </span>
      {action}
    </p>
  );
}

function DecidedAt({ call }: { call: ToolCall }) {
  const inBrowser = useInBrowser();
  const approval = approvalOf(call.status);
  if (!approval?.decided) return null;
  const { decidedAt } = approval.decided;
  return (
    <span className={approvalClass.recordTime}>
      {" "}
      {inBrowser ? `${formatClock(decidedAt)}, ` : null}
      {waitedFor(approval)}
    </span>
  );
}

/** Tracks decisions by call, where the parent does not. It sends one for each. */
export function useSubmissions(send: SendDecision) {
  const [submitter] = useState(() => new ApprovalSubmitter(send));
  const submissions = useSyncExternalStore(
    submitter.subscribe,
    submitter.getSnapshot,
    submitter.getSnapshot,
  );
  return {
    submissions,
    submit: (callId: string, decision: Decision, reason: string) => {
      submitter.setSend(send);
      submitter.submit(callId, decision, reason);
    },
  };
}
