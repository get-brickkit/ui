"use client";

import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@ui-sdk/react/collapsible";
import { ChevronRight } from "lucide-react";
import { approvalView, IDLE, RISK_LABEL } from "../core/approval";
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
import { Status } from "./status";
import { ArgumentList, TextBlock } from "./text-block";
import { Loading, Notice } from "./notice";
import { useNow } from "./use-now";

export type ToolCallProps = {
  /** Null while it loads, or when there is none. */
  call: Call | null;
  loading?: boolean | undefined;
  open?: boolean | undefined;
  defaultOpen?: boolean | undefined;
  onOpenChange?: ((open: boolean) => void) | undefined;
  now?: number | undefined;
};

/** Everything about one tool call: arguments, attempts, output, timing. */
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

  const { status } = call;
  const view = toolStatusView(status, now);
  const input = inputOf(status);
  const attempts = attemptsOf(status);
  const approval = approvalView({
    call,
    submission: IDLE,
    now,
    watched: false,
  });
  const duration = toolDuration(call, now);
  return (
    <Collapsible
      // A key, so another call starts from its own default.
      key={call.callId}
      data-brick="tool-call"
      data-status={status.type}
      className={toolCallClass.root}
      defaultOpen={defaultOpen}
      {...(open === undefined ? {} : { open })}
      {...(onOpenChange ? { onOpenChange } : {})}
    >
      <CollapsibleTrigger className={toolCallClass.trigger}>
        <ChevronRight aria-hidden="true" className={toolCallClass.chevron} />
        <span className={toolCallClass.title}>
          {revealHidden(callTitle(call))}
        </span>
        <Status tone={view.tone} label={view.label} />
        <span className={toolCallClass.duration}>
          {duration === null ? null : formatDuration(duration)}
        </span>
      </CollapsibleTrigger>
      <CollapsiblePanel>
        <div className={toolCallClass.body}>
          {call.title ? (
            <p className={toolCallClass.name}>{revealHidden(call.name)}</p>
          ) : null}
          <ArgumentList
            {...(input.complete
              ? { value: input.value }
              : { partial: input.partial })}
          />
          {approval ? (
            <div>
              <p className={toolCallClass.sectionTitle}>Approval</p>
              <p className={toolCallClass.approval}>
                {approval.message ?? `${approval.label}.`}
                {approval.reason
                  ? ` Reason: ${revealHidden(approval.reason)}`
                  : null}{" "}
                {RISK_LABEL[approval.risk]}.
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
          {status.type === "retrying" ? (
            <Status tone={view.tone} label={view.label} />
          ) : null}
          {status.type === "succeeded" ? (
            <TextBlock title="Output" text={formatJson(status.output)} />
          ) : null}
        </div>
      </CollapsiblePanel>
    </Collapsible>
  );
}

const ATTEMPT_TONE = {
  running: "running",
  failed: "bad",
  succeeded: "good",
  stopped: "muted",
} as const;
