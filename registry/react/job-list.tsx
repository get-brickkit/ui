"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { formatCount, plural, revealHidden } from "../core/format";
import { jobListClass } from "../core/job-list-styles";
import {
  countJobs,
  heldJobs,
  isSameList,
  JOB_LABEL,
  JOB_STATES,
  JOB_TONE,
  JOBS_AT_ONCE,
  jobText,
  ORDER_TEXT,
  readJobs,
  reasonText,
  sortJobs,
  tookText,
  walkJobs,
  type HeldJobs,
  type Job,
  type JobCounts,
  type JobState,
} from "../core/jobs";
import { onShortcut, SHORTCUTS } from "../core/kbd";
import { NOT_READING, type Reading } from "../core/long-list";
import { cx, statusClass } from "../core/styles";
import { Button } from "./button";
import { Kbd } from "./kbd";
import { Notice } from "./notice";
import { useNow } from "./use-now";

export type JobListProps = {
  /** The jobs. The ones that wait are in the order that they run in, and the others in any. `findJobs` picks the ones that a search means. */
  jobs: readonly Job[];
  /** How many there are of each state, when not all of them are loaded. */
  counts?: JobCounts | undefined;
  /** Shows only the jobs of this state. Null for all that have started. */
  state?: JobState | null | undefined;
  /** Runs when somebody chooses a state, and with null when they take it back. */
  onStateChange?: ((state: JobState | null) => void) | undefined;
  /** What somebody searches for. */
  search?: string | undefined;
  /** Runs with what somebody types. Without it there is no search. */
  onSearchChange?: ((search: string) => void) | undefined;
  /** The queue that the jobs are of, when it is only one. */
  queue?: string | null | undefined;
  /** The reason that the jobs failed for, when it is only one. */
  reason?: string | null | undefined;
  /** Adds a button to show the jobs of every queue, state and search again. */
  onShowAll?: (() => void) | undefined;
  /** The job that is open. */
  openId?: string | null | undefined;
  /** Runs when somebody opens a job, and with null when they close it. Without it the list only shows. */
  onOpenChange?: ((id: string | null) => void) | undefined;
  /** What to show under the job that is open, such as its details. */
  detail?: ReactNode;
  /** Names the list for a screen reader. */
  label?: string | undefined;
  /** Shows a placeholder while the jobs load. */
  loading?: boolean | undefined;
  /** Says why the jobs could not be loaded. Jobs you still pass stay in view. */
  error?: string | null | undefined;
  /** Adds a button to load them again. */
  onRetry?: (() => void) | undefined;
  /** The time to measure against, in place of the clock. For tests and still pictures. */
  now?: number | undefined;
  /** Classes for the outer box, for its size or to take its frame away. */
  className?: string | undefined;
};

/** Jobs with their state. The order stays as it is while somebody reads. */
export function JobList({
  jobs,
  counts,
  state = null,
  onStateChange,
  search = "",
  onSearchChange,
  queue = null,
  reason = null,
  onShowAll,
  openId = null,
  onOpenChange,
  detail,
  label = "Jobs",
  loading = false,
  error,
  onRetry,
  now: fixedNow,
  className,
}: JobListProps) {
  const now = useNow(true, fixedNow);
  const root = useRef<HTMLElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => walkJobs(root.current!), []);
  const canSearch = onSearchChange !== undefined;
  useEffect(() => {
    if (!canSearch) return;
    return onShortcut(input.current!, "find", () => {
      input.current!.focus();
      input.current!.select();
    });
  }, [canSearch]);

  const sorted = useMemo(() => sortJobs(jobs, state), [jobs, state]);
  const latest: HeldJobs = useMemo(
    () => ({ list: sorted.map(({ id }) => id), state, search, queue, reason }),
    [sorted, state, search, queue, reason],
  );
  const [was, setReading] = useState<Reading<HeldJobs>>(NOT_READING);
  const note = (change: Partial<Reading<HeldJobs>>) =>
    setReading((before) => ({ ...before, ...change }));
  // React does not say that the pointer left when the row under it goes away.
  useEffect(() => {
    const box = root.current!;
    const leave = () => setReading((before) => ({ ...before, pointer: false }));
    box.addEventListener("pointerleave", leave);
    return () => box.removeEventListener("pointerleave", leave);
  }, []);
  const reading = readJobs(was, latest, jobs, openId);
  if (reading !== was) setReading(reading);
  const { shown, fresh } = useMemo(
    () => heldJobs(jobs, sorted, reading.held?.list ?? null),
    [jobs, sorted, reading.held],
  );

  const [more, setMore] = useState({ of: latest, limit: JOBS_AT_ONCE });
  const limit = isSameList(more.of, latest) ? more.limit : JOBS_AT_ONCE;
  const open = shown.findIndex(({ id }) => id === openId);
  const drawn = shown.slice(0, Math.max(limit, open + 1));
  const isNarrowed =
    state !== null || search.trim() !== "" || queue !== null || reason !== null;
  const known = useMemo(() => counts ?? countJobs(jobs), [counts, jobs]);

  return (
    <section
      ref={root}
      tabIndex={-1}
      className={cx(jobListClass.root, className)}
      data-brick="job-list"
      aria-label={label}
      // All of it, because the button for the new jobs is above the rows.
      onPointerEnter={(event) =>
        event.pointerType === "mouse" && note({ pointer: true })
      }
      onBlur={(event) =>
        !event.currentTarget.contains(event.relatedTarget) &&
        note({ keyboard: false })
      }
    >
      {onSearchChange ? (
        <div className={jobListClass.find}>
          <input
            ref={input}
            type="search"
            className={jobListClass.search}
            placeholder="Find a job"
            aria-label="Search the jobs"
            aria-keyshortcuts={SHORTCUTS.find.aria}
            autoComplete="off"
            spellCheck={false}
            value={search}
            onChange={(event) => onSearchChange(event.target.value)}
            onKeyDown={(event) => {
              // It has closed the open job already.
              if (event.defaultPrevented) return;
              if (event.key !== "Escape" || search === "") return;
              event.preventDefault();
              onSearchChange("");
            }}
          />
          <Kbd name="/" silent className={jobListClass.key} />
        </div>
      ) : null}
      <div role="group" aria-label="State" className={jobListClass.states}>
        {JOB_STATES.map((each) => {
          const text = (
            <>
              <span className={jobListClass.count}>
                {formatCount(known[each])}
              </span>{" "}
              {JOB_LABEL[each]}
            </>
          );
          return onStateChange ? (
            <button
              key={each}
              type="button"
              className={jobListClass.state}
              aria-pressed={state === each}
              data-chosen={state === each || undefined}
              onClick={() => onStateChange(state === each ? null : each)}
            >
              {text}
            </button>
          ) : (
            <span key={each} className="text-[0.8125rem] text-muted-foreground">
              {text}
            </span>
          );
        })}
      </div>
      <div className={jobListClass.note}>
        {fresh > 0 ? (
          <Button
            variant="ghost"
            size="text"
            onClick={() => {
              onOpenChange?.(null);
              note({ held: latest });
            }}
          >
            {`Show ${plural(fresh, "new job")}`}
          </Button>
        ) : reading.held ? (
          "The order stays while you read"
        ) : (
          ORDER_TEXT(state)
        )}
        {queue === null && reason === null ? null : (
          <span className={jobListClass.queue}>
            <span className={jobListClass.queueName}>
              {`Only ${reason === null ? revealHidden(queue!) : reasonText({ reason })}`}
            </span>
            {onShowAll ? (
              <Button variant="ghost" size="text" onClick={onShowAll}>
                Show all jobs
              </Button>
            ) : null}
          </span>
        )}
      </div>
      {error && shown.length > 0 ? (
        <p role="alert" className={jobListClass.stale}>
          {`Not up to date: ${revealHidden(error)} `}
          {onRetry ? (
            <Button variant="ghost" size="text" onClick={onRetry}>
              Try again
            </Button>
          ) : null}
        </p>
      ) : null}
      {shown.length > 0 ? (
        <>
          <ul
            onFocus={(event) =>
              event.target.matches(":focus-visible") && note({ keyboard: true })
            }
          >
            {drawn.map((job, index) => {
              const isOpen = index === open;
              return (
                <li
                  key={job.id}
                  className={cx(
                    jobListClass.item,
                    isOpen && jobListClass.opened,
                  )}
                >
                  <Row
                    job={job}
                    now={now}
                    open={isOpen}
                    onPress={
                      onOpenChange &&
                      (() => onOpenChange(isOpen ? null : job.id))
                    }
                  />
                  {isOpen ? detail : null}
                </li>
              );
            })}
          </ul>
          {shown.length > drawn.length ? (
            <div className={jobListClass.more}>
              <Button
                variant="ghost"
                onClick={() =>
                  setMore({ of: latest, limit: drawn.length + JOBS_AT_ONCE })
                }
              >
                {`Show more of the ${formatCount(shown.length - drawn.length)} left`}
              </Button>
            </div>
          ) : null}
        </>
      ) : error ? (
        <Notice
          alert
          title="Could not load the jobs"
          text={error}
          action={onRetry ? <Button onClick={onRetry}>Try again</Button> : null}
        />
      ) : loading ? (
        <Placeholder />
      ) : onShowAll || isNarrowed ? (
        <Notice
          title="No job is here now"
          action={
            onShowAll ? (
              <Button onClick={onShowAll}>Show all jobs</Button>
            ) : null
          }
        />
      ) : (
        <Notice
          title="No jobs yet"
          text="A job shows up here when it starts."
        />
      )}
    </section>
  );
}

function Row({
  job,
  now,
  open,
  onPress,
}: {
  job: Job;
  now: number | null;
  open: boolean;
  onPress: (() => void) | undefined;
}) {
  const inside = (
    <>
      <span className={jobListClass.words}>
        <span className={jobListClass.title}>
          <span className={jobListClass.name} title={revealHidden(job.name)}>
            {revealHidden(job.name)}
          </span>{" "}
          <span className={jobListClass.id} title={revealHidden(job.id)}>
            {revealHidden(job.id)}
          </span>
        </span>{" "}
        <span className={jobListClass.text}>{jobText(job, now)}</span>
      </span>{" "}
      <span className={jobListClass.took}>{tookText(job, now)}</span>{" "}
      <span className={jobListClass.now}>
        <span className={statusClass(JOB_TONE[job.state])}>
          {JOB_LABEL[job.state]}
        </span>
      </span>
    </>
  );
  return onPress ? (
    <button
      type="button"
      data-job=""
      className={cx(jobListClass.row, jobListClass.press)}
      aria-expanded={open}
      onClick={onPress}
    >
      {inside}
    </button>
  ) : (
    <div className={jobListClass.row}>{inside}</div>
  );
}

function Placeholder() {
  return (
    <div role="status">
      <span className="sr-only">Loading the jobs</span>
      {Array.from({ length: 6 }, (_, index) => (
        <div key={index} className={jobListClass.waiting}>
          <span className={jobListClass.loading} />
        </div>
      ))}
    </div>
  );
}
