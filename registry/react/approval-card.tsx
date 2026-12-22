"use client";

import { Check, Clock, TriangleAlert, X } from "lucide-react";
import { useId, useMemo, useState, useSyncExternalStore } from "react";
import {
  approvalOf,
  ApprovalSubmitter,
  approvalView,
  IDLE,
  RISK_LABEL,
  type Submission,
} from "../core/approval";
import { formatCountdown, revealHidden } from "../core/format";
import type { Decision } from "../core/run-events";
import type { ToolCall } from "../core/run-state";
import { approvalClass } from "../core/approval-styles";
import { cx, headingClass } from "../core/styles";
import { callTitle, inputOf } from "../core/tool-view";
import { Button } from "./button";
import { Input } from "./input";
import { Status } from "./status";
import { ArgumentList } from "./text-block";
import { useNow } from "./use-now";

export type ApprovalCardProps = {
  call: ToolCall;
  /**
   * Sends the decision. Without `submission`, return a promise: the card then
   * tracks it, sends one decision however often it is clicked, and offers to
   * try again when the promise rejects.
   */
  onDecide: (decision: Decision, reason: string) => unknown;
  /** Where this browser's decision has got to, from `useAgentRun`. */
  submission?: Submission | undefined;
  /** Shows a button that closes the card once it is decided. */
  onDismiss?: (() => void) | undefined;
  /**
   * Whether somebody had this open while it was pending. The card works it out
   * by itself; set it when you keep decided cards on screen.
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
  onDismiss,
  watched: givenWatched,
  now: fixedNow,
}: ApprovalCardProps) {
  const headingId = useId();
  const [reason, setReason] = useState("");
  const own = useOwnSubmission(call.callId, onDecide);
  const submission = given ?? own.submission;
  const decide = (decision: Decision) =>
    given ? onDecide(decision, reason.trim()) : own.decide(decision, reason);

  const approval = approvalOf(call.status);
  const pending = approval?.outcome === "pending";
  const [seen, setSeen] = useState(pending);
  if (pending && !seen) setSeen(true);

  const now = useNow(pending, fixedNow);
  const view = approvalView({
    call,
    submission,
    now,
    watched: givenWatched ?? seen,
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
        <h3 id={headingId} className={headingClass}>
          {revealHidden(callTitle(call))}
        </h3>
        <Status tone={view.tone} label={view.label} />
      </div>
      {request.summary ? (
        <p className={approvalClass.summary}>{revealHidden(request.summary)}</p>
      ) : null}
      <div className={approvalClass.meta}>
        <span className={approvalClass.name}>{revealHidden(call.name)}</span>
        <span
          className={cx(
            approvalClass.risk,
            view.risk === "high" && approvalClass.highRisk,
          )}
        >
          {view.risk === "high" ? <TriangleAlert aria-hidden="true" /> : null}
          {RISK_LABEL[view.risk]}
        </span>
        {view.open && request.expiresAt !== null ? (
          <span role="timer" className={approvalClass.countdown}>
            <Clock aria-hidden="true" />
            {view.remaining === null
              ? "Has a time limit"
              : view.remaining > 0
                ? `Expires in ${formatCountdown(view.remaining)}`
                : "Time limit passed"}
          </span>
        ) : null}
      </div>
      <ArgumentList
        {...(input.complete
          ? { value: input.value }
          : { partial: input.partial })}
      />
      {view.open ? (
        <div className={approvalClass.actions}>
          <Input
            className={approvalClass.reason}
            aria-label="Reason (optional)"
            placeholder="Reason (optional)"
            value={reason}
            readOnly={busy}
            onValueChange={setReason}
          />
          <Button
            size="md"
            disabled={busy}
            focusableWhenDisabled
            onClick={() => void decide("denied")}
          >
            <X aria-hidden="true" />
            {view.retry === "denied" ? "Send denial again" : "Deny"}
          </Button>
          <Button
            size="md"
            variant="primary"
            disabled={busy}
            focusableWhenDisabled
            onClick={() => void decide("approved")}
          >
            <Check aria-hidden="true" />
            {view.retry === "approved" ? "Send approval again" : "Approve"}
          </Button>
        </div>
      ) : null}
      {view.reason ? (
        <p className={approvalClass.summary}>
          Reason: {revealHidden(view.reason)}
        </p>
      ) : null}
      <div className={approvalClass.footer}>
        <p
          role={view.error ? "alert" : "status"}
          className={cx(
            approvalClass.message,
            view.error && approvalClass.error,
          )}
        >
          {view.error ?? (view.message ? revealHidden(view.message) : null)}
        </p>
        {!view.open && onDismiss ? (
          <Button onClick={onDismiss}>Dismiss</Button>
        ) : null}
      </div>
    </section>
  );
}

/** Tracks the decision here when the parent does not. */
function useOwnSubmission(
  callId: string,
  onDecide: ApprovalCardProps["onDecide"],
) {
  const submitter = useMemo(
    () => new ApprovalSubmitter(() => Promise.resolve()),
    [],
  );
  const submissions = useSyncExternalStore(
    submitter.subscribe,
    submitter.getSnapshot,
    submitter.getSnapshot,
  );
  return {
    submission: submissions[callId] ?? IDLE,
    decide: (decision: Decision, reason: string) => {
      submitter.setSend(async (args) => onDecide(args.decision, args.reason));
      submitter.submit(callId, decision, reason);
    },
  };
}
