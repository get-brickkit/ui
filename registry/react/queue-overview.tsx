"use client";

import { useEffect, useRef, useState } from "react";
import { CALM_AREA } from "../core/chart-styles";
import { revealHidden } from "../core/format";
import {
  ASKED,
  DENSE_BARS,
  historyBars,
  historyText,
  nameParts,
  oldestText,
  QUEUES_AT_ONCE,
  queueText,
  shortCount,
  walkMore,
  type JobQueue,
} from "../core/jobs";
import { queueClass } from "../core/queue-overview-styles";
import { cx } from "../core/styles";
import { Button } from "./button";
import { Notice } from "./notice";
import { calmTexture } from "./textures";
import { useNow } from "./use-now";

export type QueueOverviewProps = {
  /** The queues, in your order. */
  queues: readonly JobQueue[];
  /** What the bars show: `Waiting, the last 5 minutes`. */
  historyLabel?: string | undefined;
  /** The name of the queue whose jobs are shown elsewhere. */
  chosen?: string | null | undefined;
  /** Runs when somebody chooses a queue, and with null when they take it back. Without it a name is only text. */
  onChoose?: ((name: string | null) => void) | undefined;
  /** Runs when somebody pauses a queue, or lets it go on. Without it there is no button. */
  onPause?: ((name: string, paused: boolean) => void) | undefined;
  /** The names of the queues that somebody asked to pause or to go on, until your server has answered. */
  asked?: readonly string[] | undefined;
  /** Nobody can press the buttons, such as while there is no connection. */
  disabled?: boolean | undefined;
  /** Names the list for a screen reader. */
  label?: string | undefined;
  /** Shows a placeholder while the queues load. */
  loading?: boolean | undefined;
  /** Says why the queues could not be loaded. */
  error?: string | null | undefined;
  /** Adds a button to load them again. */
  onRetry?: (() => void) | undefined;
  /** The time to measure against, in place of the clock. For tests and still pictures. */
  now?: number | undefined;
  /** Classes for the outer box, for its size or to take its frame away. */
  className?: string | undefined;
};

/** How far behind each queue is, with what waited over the last minutes. */
export function QueueOverview({
  queues,
  historyLabel = "Waiting over time",
  chosen = null,
  onChoose,
  onPause,
  asked = [],
  disabled = false,
  label = "Queues",
  loading = false,
  error,
  onRetry,
  now: fixedNow,
  className,
}: QueueOverviewProps) {
  const now = useNow(true, fixedNow);
  const root = useRef<HTMLElement>(null);
  useEffect(() => walkMore(root.current!, QUEUES_AT_ONCE), []);
  const [limit, setLimit] = useState(QUEUES_AT_ONCE);
  return (
    <section
      ref={root}
      className={cx(queueClass.root, className)}
      data-brick="queue-overview"
      aria-label={label}
    >
      {error ? (
        <Notice
          alert
          title="Could not load the queues"
          text={error}
          action={onRetry ? <Button onClick={onRetry}>Try again</Button> : null}
        />
      ) : loading ? (
        <Placeholder />
      ) : queues.length === 0 ? (
        <Notice
          title="No queues yet"
          text="Once a queue has jobs, it shows up here."
        />
      ) : (
        <>
          <div aria-hidden="true" className={queueClass.head}>
            <span>Queue</span>
            <span>{historyLabel}</span>
            <span className={queueClass.right}>Oldest</span>
            <span className={queueClass.right}>Waiting</span>
            <span className={queueClass.right}>Running</span>
            <span className={queueClass.right}>Failed</span>
          </div>
          <ul>
            {queues.slice(0, limit).map((queue) => (
              <Row
                key={queue.name}
                queue={queue}
                now={now}
                chosen={queue.name === chosen}
                onChoose={onChoose}
                onPause={onPause}
                asked={asked.includes(queue.name)}
                disabled={disabled}
              />
            ))}
          </ul>
          {queues.length > limit ? (
            <div className={queueClass.more}>
              <Button
                variant="ghost"
                data-more=""
                onClick={() => setLimit(limit + QUEUES_AT_ONCE)}
              >
                {`Show more of the ${shortCount(queues.length - limit)} left`}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

function Row({
  queue,
  now,
  chosen,
  onChoose,
  onPause,
  asked,
  disabled,
}: {
  queue: JobQueue;
  now: number | null;
  chosen: boolean;
  asked: boolean;
  disabled: boolean;
} & Pick<QueueOverviewProps, "onChoose" | "onPause">) {
  const { waiting, running, size, failed, paused } = queue;
  const name = revealHidden(queue.name);
  const { text, late } = queueText(queue, now);
  const isOff = disabled || asked;
  return (
    <li
      className={cx(queueClass.row, chosen && queueClass.chosen)}
      data-chosen={chosen || undefined}
    >
      <div className={queueClass.names}>
        <h3 tabIndex={-1} className={queueClass.name}>
          {onChoose ? (
            <button
              type="button"
              className={queueClass.choose}
              aria-pressed={chosen}
              aria-label={name}
              title={name}
              onClick={() => onChoose(chosen ? null : queue.name)}
            >
              <Name name={name} />
            </button>
          ) : (
            <Name name={name} />
          )}
        </h3>
        <p
          className={cx(
            queueClass.says,
            late ? queueClass.late : queueClass.none,
          )}
          title={text}
        >
          {text}
        </p>
      </div>
      <div
        role="img"
        aria-label={historyText(queue)}
        className={queueClass.history}
        data-dense={queue.history.length > DENSE_BARS || undefined}
        style={calmTexture}
      >
        {historyBars(queue.history).map((height, index) => (
          <i
            key={index}
            className={cx(queueClass.bar, CALM_AREA)}
            style={{ height: `${height}%` }}
          />
        ))}
      </div>
      <p
        className={cx(
          queueClass.number,
          queue.oldestAt === null
            ? queueClass.none
            : late && !paused && queueClass.late,
        )}
      >
        {oldestText(queue, now)}
        <span className={queueClass.label}> Oldest</span>
      </p>
      <p className={queueClass.number}>
        {shortCount(waiting)}
        <span className={queueClass.label}> Waiting</span>
      </p>
      <p className={queueClass.number}>
        {shortCount(running)}
        {size === undefined ? null : (
          <span className={queueClass.none}>{` of ${shortCount(size)}`}</span>
        )}
        <span className={queueClass.label}> Running</span>
      </p>
      <p
        className={cx(
          queueClass.number,
          failed > 0 ? queueClass.failed : queueClass.none,
        )}
      >
        {shortCount(failed)}
        <span className={queueClass.label}> Failed</span>
      </p>
      {onPause ? (
        <div className={queueClass.action}>
          <Button
            aria-disabled={isOff || undefined}
            onClick={() => !isOff && onPause(queue.name, !paused)}
          >
            {asked ? ASKED : paused ? "Go on" : "Pause"}
            <span className="sr-only">{` ${name}`}</span>
          </Button>
        </div>
      ) : null}
    </li>
  );
}

function Name({ name }: { name: string }) {
  const [start, end] = nameParts(name);
  return (
    <span className={queueClass.parts}>
      <span className={queueClass.start}>{start}</span>
      {end ? <span className={queueClass.end}>{end}</span> : null}
    </span>
  );
}

function Placeholder() {
  return (
    <div role="status">
      <span className="sr-only">Loading the queues</span>
      {Array.from({ length: 4 }, (_, index) => (
        <div key={index} className={queueClass.waiting}>
          <span className={queueClass.loadingName} />
          <span className={queueClass.loading} />
        </div>
      ))}
    </div>
  );
}
