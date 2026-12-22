"use client";

import { useEffect, useRef, useState } from "react";
import {
  IDLE,
  pinnedCalls,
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
import { announcement, runMessage, runStatusView } from "../core/tool-view";
import { ApprovalCard } from "./approval-card";
import { Button } from "./button";
import { Loading, Notice } from "./notice";
import { RunTimeline } from "./run-timeline";
import { Status } from "./status";
import { ToolCall } from "./tool-call";
import { useNow } from "./use-now";

const CLOSED: Connection = { status: "closed" };
const NONE: Readonly<Record<string, Submission>> = {};

export type AgentRunScreenProps = {
  /** Null while it loads. */
  run: RunState | null;
  connection?: Connection | undefined;
  submissions?: Readonly<Record<string, Submission>> | undefined;
  onDecide?:
    | ((callId: string, decision: Decision, reason: string) => unknown)
    | undefined;
  onReconnect?: (() => void) | undefined;
  /** The selected row. Without it, the screen follows the newest step. */
  value?: string | null | undefined;
  onValueChange?: ((value: string | null) => void) | undefined;
  error?: string | null | undefined;
  now?: number | undefined;
  className?: string | undefined;
};

/** A run, its timeline, the selected step, and the approvals it waits for. */
export function AgentRunScreen({
  run,
  connection = CLOSED,
  submissions = NONE,
  onDecide,
  onReconnect,
  value,
  onValueChange,
  error,
  now: fixedNow,
  className,
}: AgentRunScreenProps) {
  const now = useNow(run !== null && !isRunOver(run), fixedNow);
  const [ownValue, setOwnValue] = useState<string | null>(null);
  const [watched, setWatched] = useState<ReadonlySet<string>>(new Set());
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());
  const [said, setSaid] = useState<{
    before: Parameters<typeof announcement>[0] | null;
    text: string;
  }>({ before: null, text: "" });
  const detail = useRef<HTMLDivElement>(null);
  const pinnedRef = useRef<HTMLDivElement>(null);

  // Kept from the previous render, so what changed can be told from it.
  if (run) {
    const nextWatched = watchPending(watched, run);
    if (nextWatched !== watched) setWatched(nextWatched);
    const before = said.before;
    if (before?.run !== run || before.connection !== connection) {
      const after = { run, connection, submissions };
      const text = before ? announcement(before, after) : null;
      setSaid({ before: after, text: text ?? said.text });
    }
  }

  const pinned = run
    ? pinnedCalls({ run, submissions, watched, dismissed })
    : [];
  const pinnedIds = pinned.map((call) => call.callId).join("\n");
  const hadFocus = useRef(false);
  useEffect(() => {
    // The card that had the focus is gone. Keep the keyboard on this screen.
    if (hadFocus.current && document.activeElement === document.body) {
      detail.current?.focus({ preventScroll: true });
    }
    hadFocus.current =
      pinnedRef.current?.contains(document.activeElement) ?? false;
  }, [pinnedIds]);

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

  const over = isRunOver(run);
  const status = runStatusView(run);
  const link = connectionView(connection, run);
  const latest = run.items.at(-1);
  const follows =
    latest === undefined
      ? null
      : latest.kind === "tool"
        ? toolRow(latest.callId)
        : messageRow(latest.messageId);
  const chosen = value === undefined ? ownValue : value;
  const shown = chosen ?? follows;
  const item = shown === null ? undefined : itemOfRow(run, shown);
  const select = (next: string | null) => {
    if (value === undefined) setOwnValue(next);
    onValueChange?.(next);
  };
  const ended = "endedAt" in run.status ? run.status.endedAt : now;
  const elapsed =
    run.startedAt === null || ended === null ? null : ended - run.startedAt;
  const problem = link.message ?? runMessage(run);

  return (
    <section
      aria-label={run.title ?? "Agent run"}
      data-brick="agent-run-screen"
      data-connection={connection.status}
      data-run={run.status.type}
      className={cx(screenClass.root, className)}
    >
      <header className={screenClass.header}>
        <div className={screenClass.headerRow}>
          <h2 className={screenClass.title}>
            {revealHidden(run.title ?? "Agent run")}
          </h2>
          <div className={screenClass.facts}>
            <span className={screenClass.elapsed}>
              {elapsed === null ? null : formatDuration(elapsed)}
            </span>
            <Status tone={status.tone} label={status.label} />
            {over ? null : <Status tone={link.tone} label={link.label} />}
          </div>
        </div>
        <div className={screenClass.messageRow}>
          <p className={screenClass.message}>
            {problem ? revealHidden(problem) : null}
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
        {said.text}
      </p>

      {pinned.length > 0 ? (
        <div
          ref={pinnedRef}
          role="group"
          aria-label={`${plural(pinned.length, "approval")} to look at`}
          className={screenClass.pinned}
          onFocus={() => (hadFocus.current = true)}
          onBlur={(event) => {
            if (event.relatedTarget) hadFocus.current = false;
          }}
        >
          {pinned.map((call) => (
            <ApprovalCard
              key={call.callId}
              call={call}
              now={fixedNow}
              submission={submissions[call.callId] ?? IDLE}
              onDecide={(decision, reason) =>
                onDecide?.(call.callId, decision, reason)
              }
              onDismiss={() =>
                setDismissed(new Set([...dismissed, call.callId]))
              }
            />
          ))}
        </div>
      ) : null}

      <div className={screenClass.body}>
        <div className={screenClass.timeline}>
          <RunTimeline
            run={run}
            value={shown}
            onValueChange={select}
            now={fixedNow}
          />
        </div>
        <div
          ref={detail}
          tabIndex={-1}
          role="region"
          aria-label="Selected step"
          className={screenClass.detail}
        >
          <div className={screenClass.detailHead}>
            <span className={textBlockClass.title}>
              {chosen === null && !over ? "Newest step" : "Selected step"}
            </span>
            {chosen !== null && !over ? (
              <Button variant="ghost" onClick={() => select(null)}>
                Follow newest
              </Button>
            ) : null}
          </div>
          {item?.kind === "tool" ? (
            <ToolCall
              // Starts closed while its card above shows the same arguments.
              key={`${item.callId} ${pinned.includes(item)}`}
              call={item}
              defaultOpen={!pinned.includes(item)}
              now={fixedNow}
            />
          ) : item ? (
            <p className={screenClass.text}>{revealHidden(item.text)}</p>
          ) : (
            <Notice title="Nothing selected" />
          )}
        </div>
      </div>
    </section>
  );
}
