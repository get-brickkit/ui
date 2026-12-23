"use client";

import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  approvalsInView,
  IDLE,
  watchPending,
  type Submission,
} from "../core/approval";
import { formatDuration, plural, revealHidden } from "../core/format";
import type { Decision } from "../core/run-events";
import { connectionView, type Connection } from "../core/run-controller";
import { isRunOver, type RunState } from "../core/run-state";
import { screenClass } from "../core/screen-styles";
import { cx, textBlockClass } from "../core/styles";
import { itemOfRow, messageRow, toolRow } from "../core/timeline";
import { announcement, runStatusView, runSummary } from "../core/tool-view";
import { ApprovalCard, ApprovalRecord, useSubmissions } from "./approval-card";
import { Button } from "./button";
import { Loading, Notice } from "./notice";
import { RunTimeline, useRunKey } from "./run-timeline";
import { Status } from "./status";
import { ToolCallDetail } from "./tool-call";
import { useNow } from "./use-now";

const CLOSED: Connection = { status: "closed" };

export type AgentRunScreenProps = {
  /** Null while it loads. */
  run: RunState | null;
  /** The state of the event stream, from `useAgentRun`. */
  connection?: Connection | undefined;
  /** This browser's decisions by call id, from `useAgentRun`. Without them, return a promise from `onDecide`, and the screen tracks it. */
  submissions?: Readonly<Record<string, Submission>> | undefined;
  /** Runs when somebody approves or denies a call. */
  onDecide?:
    | ((callId: string, decision: Decision, reason: string) => unknown)
    | undefined;
  /** Adds a button that connects at once while the stream is down. */
  onReconnect?: (() => void) | undefined;
  /** The selected row. Without it, the screen follows the newest step. */
  value?: string | null | undefined;
  /** Runs when somebody selects a row. Null means the newest step again. */
  onValueChange?: ((value: string | null) => void) | undefined;
  /** Says why the run could not be loaded. */
  error?: string | null | undefined;
  /** Replaces the clock, for tests and still previews. */
  now?: number | undefined;
  /** For the outer element. */
  className?: string | undefined;
};

/** A run, its timeline, the selected step, and the approvals it waits for. */
export function AgentRunScreen(props: AgentRunScreenProps) {
  return <Screen key={useRunKey(props.run)} {...props} />;
}

function Screen({
  run,
  connection = CLOSED,
  submissions: given,
  onDecide,
  onReconnect,
  value,
  onValueChange,
  error,
  now: fixedNow,
  className,
}: AgentRunScreenProps) {
  const over = run !== null && isRunOver(run);
  const clock = useNow(run !== null && !over, fixedNow);
  // Nothing is known about the time after a drop, so the run's clocks stop.
  const now = connection.status === "reconnecting" ? connection.since : clock;

  const own = useSubmissions(async ({ callId, decision, reason }) =>
    onDecide?.(callId, decision, reason),
  );
  const submissions = given ?? own.submissions;
  const decide = given ? onDecide : onDecide && own.submit;

  const [ownValue, setOwnValue] = useState<string | null>(null);
  const [watched, setWatched] = useState<ReadonlySet<string>>(new Set());
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());
  const [said, setSaid] = useState<{
    before: Parameters<typeof announcement>[0] | null;
    text: string;
  }>({ before: null, text: "" });

  // Kept from the previous render, so what changed can be told from it.
  if (run) {
    const nextWatched = watchPending(watched, run);
    if (nextWatched !== watched) setWatched(nextWatched);
    const { before } = said;
    if (before?.run !== run || before.connection !== connection) {
      const after = { run, connection, submissions };
      const text = before ? announcement(before, after) : null;
      setSaid({ before: after, text: text ?? said.text });
    }
  }

  const { pending, settled } = run
    ? approvalsInView({ run, watched, dismissed })
    : { pending: [], settled: [] };

  const step = useRef<HTMLDivElement>(null);
  const cards = useRef<HTMLDivElement>(null);
  const hadFocus = useRef(false);
  const pendingIds = pending.map((call) => call.callId).join("\n");
  useEffect(() => {
    // The card that had the focus is gone. Keep the keyboard on this screen.
    if (hadFocus.current && document.activeElement === document.body) {
      step.current?.focus({ preventScroll: true });
    }
    hadFocus.current = cards.current?.contains(document.activeElement) ?? false;
  }, [pendingIds]);

  if (error || !run) {
    return (
      <section
        aria-label="Agent run"
        data-brick="agent-run-screen"
        className={cx(screenClass.root, className)}
      >
        {error ? (
          <Notice
            alert
            title="Could not load the run"
            text={error}
            action={
              onReconnect ? (
                <Button onClick={onReconnect}>Try again</Button>
              ) : null
            }
          />
        ) : (
          <Loading label="Loading the run" rows={6} />
        )}
      </section>
    );
  }

  const title = revealHidden(run.title ?? "Agent run");
  const status = runStatusView(run, connection);
  const link = connectionView(connection, run, clock);
  const latest = run.items.at(-1);
  const newest =
    latest === undefined
      ? null
      : latest.kind === "tool"
        ? toolRow(latest.callId)
        : messageRow(latest.messageId);
  const chosen = value === undefined ? ownValue : value;
  const shown = chosen ?? newest;
  const item = shown === null ? undefined : itemOfRow(run, shown);
  // The card already shows everything about a call that is pending.
  const inCard = item?.kind === "tool" && pending.includes(item);
  const select = (next: string | null) => {
    if (value === undefined) setOwnValue(next);
    onValueChange?.(next);
  };
  const ended = "endedAt" in run.status ? run.status.endedAt : now;
  const elapsed =
    run.startedAt === null || ended === null ? null : ended - run.startedAt;

  return (
    <section
      aria-label={title}
      data-brick="agent-run-screen"
      data-connection={connection.status}
      data-run={run.status.type}
      className={cx(screenClass.root, className)}
    >
      <header className={screenClass.header}>
        <div className={screenClass.headerRow}>
          <h2
            dir="auto"
            className={screenClass.title}
            title={run.title === null ? undefined : title}
          >
            {title}
          </h2>
          <div className={screenClass.facts}>
            <span className={screenClass.elapsed}>
              {elapsed === null ? null : formatDuration(elapsed)}
            </span>
            <Status tone={status.tone} label={status.label} />
            {over ? null : (
              <Status tone={link.tone} mark={link.mark} label={link.label} />
            )}
          </div>
        </div>
        <div className={screenClass.summaryRow}>
          <p
            className={cx(
              screenClass.summary,
              run.status.type === "failed"
                ? screenClass.failure
                : screenClass.calm,
            )}
          >
            {revealHidden(link.message ?? runSummary(run, now))}
          </p>
          {connection.status === "reconnecting" && onReconnect ? (
            <Button
              variant="ghost"
              size="text"
              className={screenClass.reconnect}
              onClick={onReconnect}
            >
              Connect now
            </Button>
          ) : null}
        </div>
      </header>

      <p role="status" className="sr-only">
        {revealHidden(said.text)}
      </p>

      <div className={screenClass.body}>
        <div className={screenClass.timeline}>
          <RunTimeline
            run={run}
            value={shown}
            onValueChange={select}
            clipSelected
            now={now ?? undefined}
          />
        </div>
        <div className={screenClass.side}>
          {pending.length > 0 ? (
            <div
              ref={cards}
              role="group"
              aria-label={plural(pending.length, "pending approval")}
              className={screenClass.approvals}
              onFocus={() => (hadFocus.current = true)}
              onBlur={(event) => {
                if (event.relatedTarget) hadFocus.current = false;
              }}
            >
              {pending.map((call) => (
                <ApprovalCard
                  key={call.callId}
                  call={call}
                  now={fixedNow}
                  submission={submissions[call.callId] ?? IDLE}
                  onDecide={(decision, reason) =>
                    decide?.(call.callId, decision, reason)
                  }
                />
              ))}
            </div>
          ) : null}
          {settled.length > 0 ? (
            <div className={screenClass.records}>
              {settled.map((call) => (
                <ApprovalRecord
                  key={call.callId}
                  call={call}
                  submission={submissions[call.callId] ?? IDLE}
                  action={
                    <Button
                      variant="ghost"
                      size="icon"
                      className="-my-1"
                      aria-label="Put this record away"
                      onClick={() =>
                        setDismissed(new Set([...dismissed, call.callId]))
                      }
                    >
                      <X aria-hidden="true" />
                    </Button>
                  }
                />
              ))}
            </div>
          ) : null}
          {inCard || run.items.length === 0 ? null : (
            <div
              ref={step}
              tabIndex={-1}
              role="region"
              aria-label="Step"
              className={screenClass.step}
            >
              {over ? null : (
                <div className={screenClass.stepHead}>
                  <span className={textBlockClass.title}>
                    {chosen === null ? "Newest step" : "Selected step"}
                  </span>
                  {chosen === null ? null : (
                    <Button
                      variant="ghost"
                      size="text"
                      onClick={() => select(null)}
                    >
                      Follow newest
                    </Button>
                  )}
                </div>
              )}
              {item?.kind === "tool" ? (
                <ToolCallDetail
                  key={item.callId}
                  call={item}
                  hideApproval={settled.includes(item)}
                  now={now ?? undefined}
                />
              ) : item ? (
                <p dir="auto" className={screenClass.text}>
                  {revealHidden(item.text)}
                </p>
              ) : (
                <Notice title="This step is gone" />
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
