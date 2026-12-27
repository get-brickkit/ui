"use client";

import { useEffect, useRef, useState } from "react";
import { ditherMaskStyle } from "@/lib/dither";
import { plural } from "../core/format";
import { jobClass, TRY_FILL, TRY_LEVEL } from "../core/job-details-styles";
import {
  ACTION_LABEL,
  actionsOf,
  ASKED,
  jobFacts,
  jobHeading,
  TRIES_AT_ONCE,
  tryRows,
  walkMore,
  type Job,
  type JobAction,
  type TryRow,
} from "../core/jobs";
import { cx } from "../core/styles";
import { Button } from "./button";
import { Notice } from "./notice";
import { useInBrowser, useNow } from "./use-now";

export type JobDetailsProps = {
  /** The job. Null while it loads. */
  job: Job | null;
  /** How many jobs of its queue come first, for one that waits. */
  ahead?: number | null | undefined;
  /** Runs when somebody wants to stop the job, to try it now or to run it again. Without it there are no buttons. */
  onAction?: ((action: JobAction) => void) | undefined;
  /** What somebody asked for, until your server has answered. */
  asked?: JobAction | null | undefined;
  /** Nobody can press the buttons, such as while there is no connection. */
  disabled?: boolean | undefined;
  /** Says why the job could not be loaded. */
  error?: string | null | undefined;
  /** Adds a button to load it again. */
  onRetry?: (() => void) | undefined;
  /** The time to measure against, in place of the clock. For tests and still pictures. */
  now?: number | undefined;
  /** Classes for the outer box, for its size or to take its frame away. */
  className?: string | undefined;
};

const textureOf = (level: number | null) =>
  level === null ? {} : ditherMaskStyle(level, { matrix: "bayer8" });
const TEXTURE: Record<TryRow["kind"], ReturnType<typeof textureOf>> = {
  work: textureOf(TRY_LEVEL.work),
  waiting: textureOf(TRY_LEVEL.waiting),
  failed: textureOf(TRY_LEVEL.failed),
};

/** One job with its tries and the time between them, on one line of time. */
export function JobDetails({
  job,
  ahead = null,
  onAction,
  asked = null,
  disabled = false,
  error,
  onRetry,
  now: fixedNow,
  className,
}: JobDetailsProps) {
  const now = useNow(true, fixedNow);
  const inBrowser = useInBrowser();
  const root = useRef<HTMLElement>(null);
  useEffect(() => walkMore(root.current!, TRIES_AT_ONCE, "ol"), []);
  const [limit, setLimit] = useState(TRIES_AT_ONCE);
  if (error || !job) {
    return (
      <section
        ref={root}
        className={cx(jobClass.root, className)}
        data-brick="job-details"
        aria-label="Job"
      >
        {error ? (
          <Notice
            alert
            title="Could not load the job"
            text={error}
            action={
              onRetry ? <Button onClick={onRetry}>Try again</Button> : null
            }
          />
        ) : (
          <div role="status" className="flex flex-col gap-4 py-2">
            <span className="sr-only">Loading the job</span>
            <span className={cx(jobClass.loading, "h-8 w-1/2")} />
            <span className={jobClass.loading} />
            <span className={jobClass.loading} />
          </div>
        )}
      </section>
    );
  }
  const { title, text } = jobHeading(job, now, ahead);
  const { rows, earlier } = tryRows(job, now, limit);
  const actions = onAction ? actionsOf(job) : [];
  const isOff = disabled || asked !== null;
  return (
    <section
      ref={root}
      className={cx(jobClass.root, className)}
      data-brick="job-details"
      aria-label="Job"
    >
      <div className={jobClass.head}>
        <div className={jobClass.words}>
          <h3 className={jobClass.title}>{title}</h3>
          <p className={jobClass.text}>{text}</p>
        </div>
        {actions.length > 0 ? (
          <div className={jobClass.actions}>
            {actions.map((action) => (
              <Button
                key={action}
                size="md"
                variant={action === "stop" ? "outline" : "primary"}
                aria-disabled={isOff || undefined}
                onClick={() => !isOff && onAction?.(action)}
              >
                {asked === action ? ASKED : ACTION_LABEL[action]}
              </Button>
            ))}
          </div>
        ) : null}
      </div>
      {earlier > 0 ? (
        <div className={jobClass.earlier}>
          <Button
            variant="ghost"
            data-more=""
            onClick={() => setLimit(limit + TRIES_AT_ONCE)}
          >
            {`Show more of the ${plural(earlier, "earlier try", "earlier tries")}`}
          </Button>
        </div>
      ) : null}
      {rows.length > 0 ? (
        <ol tabIndex={-1} className={jobClass.tries} aria-label="Tries">
          {rows.map((row) => (
            <li key={row.key} className={jobClass.row}>
              <span className={jobClass.label}>{row.label}</span>
              <span>
                {row.title} <span className={jobClass.note}>{row.note}</span>
              </span>
              <span aria-hidden="true" className={jobClass.line}>
                <i
                  className={cx(jobClass.fill, TRY_FILL[row.kind])}
                  style={{
                    left: `${row.start}%`,
                    width: `${row.size}%`,
                    ...TEXTURE[row.kind],
                  }}
                />
              </span>
              <span className={jobClass.took}>{row.took}</span>
            </li>
          ))}
        </ol>
      ) : null}
      <dl className={jobClass.facts}>
        {jobFacts(job, now, inBrowser).map(({ name, value }, index) => (
          <div key={index} className={jobClass.fact}>
            <dt className={jobClass.factName}>{name}</dt>
            <dd className={jobClass.factValue}>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
