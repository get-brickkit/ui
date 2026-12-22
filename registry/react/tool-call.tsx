"use client";

import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@ui-sdk/react/collapsible";
import { ChevronRight } from "lucide-react";
import {
  approvalOf,
  approvalView,
  IDLE,
  RISK_LABEL,
  waitedFor,
} from "../core/approval";
import { formatDuration, formatJson, revealHidden } from "../core/format";
import { isOpen, type ToolCall as Call } from "../core/run-state";
import { toolCallClass } from "../core/tool-call-styles";
import {
  attemptsOf,
  callTitle,
  inputOf,
  toolDuration,
  toolStatusView,
} from "../core/tool-view";
import { Loading, Notice } from "./notice";
import { Status } from "./status";
import { ArgumentList, TextBlock } from "./text-block";
import { useNow } from "./use-now";

export type ToolCallProps = {
  /** Null while it loads, or when there is none. */
  call: Call | null;
  /** Shows a placeholder while `call` is null. */
  loading?: boolean | undefined;
  /** Whether the details show. Set it to control them. */
  open?: boolean | undefined;
  /** Whether the details show at first. */
  defaultOpen?: boolean | undefined;
  /** Runs when somebody opens or closes the details. */
  onOpenChange?: ((open: boolean) => void) | undefined;
  /** Replaces the clock, for tests and still previews. */
  now?: number | undefined;
};

/** One tool call as a row that opens to everything about it. */
export function ToolCall({
  call,
  loading,
  open,
  defaultOpen = false,
  onOpenChange,
  now: fixedNow,
}: ToolCallProps) {
  const now = useNow(call !== null && isOpen(call.status), fixedNow);
  if (!call) {
    return (
      <div className={toolCallClass.root}>
        {loading ? (
          <Loading label="Loading the tool call" rows={3} />
        ) : (
          <Notice title="No tool call selected" />
        )}
      </div>
    );
  }
  const view = toolStatusView(call.status, now);
  const duration = toolDuration(call, now);
  return (
    <Collapsible
      // A key, so another call starts from its own default.
      key={call.callId}
      data-brick="tool-call"
      data-status={call.status.type}
      className={toolCallClass.root}
      defaultOpen={defaultOpen}
      {...(open === undefined ? {} : { open })}
      {...(onOpenChange ? { onOpenChange } : {})}
    >
      <CollapsibleTrigger className={toolCallClass.trigger}>
        <ChevronRight aria-hidden="true" className={toolCallClass.chevron} />
        <span dir="auto" className={toolCallClass.title}>
          {revealHidden(callTitle(call))}
        </span>
        <Status tone={view.tone} label={view.label} />
        <span className={toolCallClass.duration}>
          {duration === null ? null : formatDuration(duration)}
        </span>
      </CollapsibleTrigger>
      <CollapsiblePanel>
        <div className={toolCallClass.body}>
          <Sections call={call} now={now} />
        </div>
      </CollapsiblePanel>
    </Collapsible>
  );
}

export type ToolCallDetailProps = {
  /** The call to show. */
  call: Call;
  /** Leaves the approval out, when it is on screen already. */
  hideApproval?: boolean | undefined;
  /** Replaces the clock, for tests and still previews. */
  now?: number | undefined;
};

/** Everything about one tool call, without a frame, for a pane of your own. */
export function ToolCallDetail({
  call,
  hideApproval = false,
  now: fixedNow,
}: ToolCallDetailProps) {
  const now = useNow(isOpen(call.status), fixedNow);
  const view = toolStatusView(call.status, now);
  const duration = toolDuration(call, now);
  return (
    <div
      data-brick="tool-call"
      data-status={call.status.type}
      className={toolCallClass.detail}
    >
      <div className={toolCallClass.head}>
        <h3 dir="auto" className={toolCallClass.fullTitle}>
          {revealHidden(callTitle(call))}
        </h3>
        <div className={toolCallClass.facts}>
          <Status tone={view.tone} label={view.label} />
          {duration === null ? null : (
            <span className={toolCallClass.headDuration}>
              {formatDuration(duration)}
            </span>
          )}
        </div>
      </div>
      <Sections call={call} now={now} hideApproval={hideApproval} />
    </div>
  );
}

function Sections({
  call,
  now,
  hideApproval = false,
}: {
  call: Call;
  now: number | null;
  hideApproval?: boolean;
}) {
  const { status } = call;
  const input = inputOf(status);
  const attempts = attemptsOf(status);
  const asked = approvalOf(status);
  const approval = approvalView({
    call,
    submission: IDLE,
    now,
    watched: false,
  });
  return (
    <div className={toolCallClass.detail}>
      {call.title ? (
        <p className={toolCallClass.name}>{revealHidden(call.name)}</p>
      ) : null}
      <ArgumentList
        {...(input.complete
          ? { value: input.value }
          : { partial: input.partial })}
      />
      {asked && approval && !hideApproval ? (
        <div>
          <p className={toolCallClass.sectionTitle}>Approval</p>
          <p className={toolCallClass.approval}>
            {[
              revealHidden(approval.message ?? `${approval.label}.`),
              approval.reason ? `Reason: ${revealHidden(approval.reason)}` : "",
              `${RISK_LABEL[approval.risk]}${asked.decided ? `, decided ${waitedFor(asked)}` : ""}.`,
            ]
              .filter(Boolean)
              .join(" ")}
          </p>
        </div>
      ) : null}
      {attempts.length > 0 ? (
        <div>
          <p className={toolCallClass.sectionTitle}>Attempts</p>
          <ol className={toolCallClass.attempts}>
            {attempts.map((attempt) => (
              <li key={attempt.number} className={toolCallClass.attempt}>
                <div className={toolCallClass.attemptHead}>
                  <Status
                    tone={ATTEMPT_TONE[attempt.result]}
                    label={`Attempt ${attempt.number} ${attempt.result === "running" ? "is running" : attempt.result}`}
                  />
                  <span className={toolCallClass.duration}>
                    {attempt.endedAt === null && now === null
                      ? null
                      : formatDuration(
                          (attempt.endedAt ?? now!) - attempt.startedAt,
                        )}
                  </span>
                </div>
                {attempt.error ? (
                  <p className={toolCallClass.attemptError}>
                    {revealHidden(attempt.error)}
                  </p>
                ) : null}
              </li>
            ))}
          </ol>
        </div>
      ) : null}
      {status.type === "succeeded" ? (
        <TextBlock title="Output" text={formatJson(status.output)} />
      ) : null}
    </div>
  );
}

const ATTEMPT_TONE = {
  running: "running",
  failed: "bad",
  succeeded: "good",
  stopped: "muted",
} as const;
