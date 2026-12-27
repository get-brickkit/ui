"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { ditherMaskStyle } from "@/lib/dither";
import { formatCount, revealHidden } from "../core/format";
import {
  RUN_FILL,
  RUN_LEVEL,
  scheduleClass,
} from "../core/job-schedule-styles";
import {
  ASKED,
  isOverdue,
  missedRun,
  nextText,
  runAt,
  runForKey,
  runKey,
  RUNS_SHOWN,
  runText,
  runsWidth,
  SCHEDULES_AT_ONCE,
  scheduleText,
  walkMore,
  type Schedule,
  type ScheduledRun,
} from "../core/jobs";
import { cx, TONE_TEXT } from "../core/styles";
import { Button } from "./button";
import { Notice } from "./notice";
import { useInBrowser, useNow } from "./use-now";

export type JobScheduleProps = {
  /** What runs by the clock, in your order. */
  schedules: readonly Schedule[];
  /** Runs when somebody starts one now, with the time of the missed run that it makes up for, or null. Without it there is no button. */
  onRun?: ((id: string, missedAt: number | null) => void) | undefined;
  /** The ids that somebody asked to run, until your server has answered. */
  asked?: readonly string[] | undefined;
  /** Nobody can press the buttons, such as while there is no connection. */
  disabled?: boolean | undefined;
  /** The heading. */
  title?: string | undefined;
  /** Shows a placeholder while the schedule loads. */
  loading?: boolean | undefined;
  /** Says why the schedule could not be loaded. */
  error?: string | null | undefined;
  /** Adds a button to load it again. */
  onRetry?: (() => void) | undefined;
  /** The time to measure against, in place of the clock. For tests and still pictures. */
  now?: number | undefined;
  /** Classes for the outer box, for its size or to take its frame away. */
  className?: string | undefined;
};

const TEXTURE = Object.fromEntries(
  Object.entries(RUN_LEVEL).map(([state, level]) => [
    state,
    level === null ? {} : ditherMaskStyle(level, { matrix: "bayer8" }),
  ]),
) as Record<ScheduledRun["state"], ReturnType<typeof ditherMaskStyle>>;

/** What runs by the clock, with its last runs and the ones that never started. */
export function JobSchedule({
  schedules,
  onRun,
  asked = [],
  disabled = false,
  title = "Schedule",
  loading = false,
  error,
  onRetry,
  now: fixedNow,
  className,
}: JobScheduleProps) {
  const now = useNow(true, fixedNow);
  const root = useRef<HTMLElement>(null);
  useEffect(() => walkMore(root.current!, SCHEDULES_AT_ONCE), []);
  const [limit, setLimit] = useState(SCHEDULES_AT_ONCE);
  return (
    <section
      ref={root}
      className={cx(scheduleClass.root, className)}
      data-brick="job-schedule"
      aria-label={title}
    >
      <h2 className={scheduleClass.head}>{title}</h2>
      {error ? (
        <Notice
          alert
          title="Could not load the schedule"
          text={error}
          action={onRetry ? <Button onClick={onRetry}>Try again</Button> : null}
        />
      ) : loading ? (
        <div role="status">
          <span className="sr-only">Loading the schedule</span>
          {[0, 1, 2].map((index) => (
            <div key={index} className={scheduleClass.waiting}>
              <div className={scheduleClass.loading} />
            </div>
          ))}
        </div>
      ) : schedules.length === 0 ? (
        <Notice title="Nothing runs by the clock" />
      ) : (
        <ul>
          {schedules.slice(0, limit).map((schedule) => (
            <Item
              key={schedule.id}
              schedule={schedule}
              now={now}
              onRun={onRun}
              asked={asked.includes(schedule.id)}
              disabled={disabled}
            />
          ))}
        </ul>
      )}
      {!error && !loading && schedules.length > limit ? (
        <div className={scheduleClass.more}>
          <Button
            variant="ghost"
            data-more=""
            onClick={() => setLimit(limit + SCHEDULES_AT_ONCE)}
          >
            {`Show more of the ${formatCount(schedules.length - limit)} left`}
          </Button>
        </div>
      ) : null}
    </section>
  );
}

function Item({
  schedule: all,
  now,
  onRun,
  asked,
  disabled,
}: {
  schedule: Schedule;
  now: number | null;
  asked: boolean;
  disabled: boolean;
} & Pick<JobScheduleProps, "onRun">) {
  const inBrowser = useInBrowser();
  /** The run that is read out, by its `runKey`, so a new one does not change it. */
  const [reading, setReading] = useState<string | null>(null);
  const schedule = { ...all, runs: all.runs.slice(-RUNS_SHOWN) };
  const { runs } = schedule;
  const last = runs.length - 1;
  const found = runs.findIndex((_, index) => runKey(runs, index) === reading);
  const active = found < 0 ? null : found;
  const read = (index: number | null) =>
    setReading(index === null ? null : runKey(runs, index));

  const name = revealHidden(schedule.name);
  const { text, tone } = scheduleText(schedule, inBrowser);
  const missed = missedRun(schedule);
  const isOff = disabled || asked;

  const point = (event: PointerEvent<HTMLElement>) => {
    // A finger that only touches reads a run. Moving up or down scrolls.
    if (event.pointerType !== "mouse" && event.type === "pointerleave") return;
    if (/leave|cancel/.test(event.type)) return read(null);
    const box = event.currentTarget.getBoundingClientRect();
    read(runAt(box, event.clientX, runs.length));
  };
  const step = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const to = runForKey(event.key, active ?? last, runs.length);
    if (to === null) return;
    event.preventDefault();
    read(to);
  };
  return (
    <li className={scheduleClass.item}>
      <div className={scheduleClass.line}>
        <h3 tabIndex={-1} className={scheduleClass.name}>
          {name}
        </h3>
        <span
          className={cx(
            scheduleClass.next,
            isOverdue(schedule, now)
              ? scheduleClass.late
              : "text-muted-foreground",
          )}
        >
          {nextText(schedule, now)}
        </span>
      </div>
      {runs.length > 0 ? (
        <div
          role="slider"
          tabIndex={0}
          aria-label={`Runs of ${name}`}
          aria-valuemin={1}
          aria-valuemax={runs.length}
          aria-valuenow={(active ?? last) + 1}
          aria-valuetext={runText(schedule, active ?? last, inBrowser)}
          className={scheduleClass.runs}
          style={{ maxWidth: runsWidth(runs.length) }}
          onPointerDown={point}
          onPointerMove={point}
          onPointerLeave={point}
          onPointerCancel={point}
          onKeyDown={step}
          onFocus={(event) =>
            event.currentTarget.matches(":focus-visible") && read(last)
          }
          onBlur={() => read(null)}
        >
          {runs.map((run, index) => (
            <i
              key={runKey(runs, index)}
              aria-hidden="true"
              className={scheduleClass.run}
              data-active={index === active || undefined}
            >
              <u className={RUN_FILL[run.state]} style={TEXTURE[run.state]} />
            </i>
          ))}
        </div>
      ) : null}
      <div className={scheduleClass.foot}>
        <p
          className={cx(
            scheduleClass.text,
            active === null ? TONE_TEXT[tone] : "text-foreground",
          )}
        >
          {active === null ? text : runText(schedule, active, inBrowser)}
        </p>
        {onRun ? (
          <Button
            aria-disabled={isOff || undefined}
            onClick={() => !isOff && onRun(schedule.id, missed?.at ?? null)}
          >
            {asked ? ASKED : missed ? "Run the missed one" : "Run now"}
            <span className="sr-only">{` ${name}`}</span>
          </Button>
        ) : null}
      </div>
    </li>
  );
}
