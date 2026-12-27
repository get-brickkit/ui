"use client";

import { useEffect, useRef, useState } from "react";
import { failedClass } from "../core/failed-jobs-styles";
import { formatCount, plural } from "../core/format";
import {
  againText,
  ASKED,
  groupText,
  isLongReason,
  lookText,
  reasonText,
  stillFails,
  walkReasons,
  type FailedGroup,
  REASONS_AT_ONCE,
} from "../core/jobs";
import { cx } from "../core/styles";
import { Button } from "./button";
import { Notice } from "./notice";
import { useInBrowser, useNow } from "./use-now";

export type FailedJobsProps = {
  /** One for each reason. `groupFailures` makes them from jobs. */
  groups: readonly FailedGroup[];
  /** Runs with the reason of a group whose jobs should run again. Without it there is no button. */
  onRunAgain?: ((reason: string) => void) | undefined;
  /** Runs with the reason of a group that somebody wants to see. */
  onLook?: ((reason: string) => void) | undefined;
  /** The reasons whose jobs somebody asked to run again, until your server has answered. */
  asked?: readonly string[] | undefined;
  /** Nobody can run jobs again, such as while there is no connection. */
  disabled?: boolean | undefined;
  /** The heading. */
  title?: string | undefined;
  /** Shows a placeholder while the groups load. */
  loading?: boolean | undefined;
  /** Says why the groups could not be loaded. */
  error?: string | null | undefined;
  /** Adds a button to load them again. */
  onRetry?: (() => void) | undefined;
  /** The time to measure against, in place of the clock. For tests and still pictures. */
  now?: number | undefined;
  /** Classes for the outer box, for its size or to take its frame away. */
  className?: string | undefined;
};

/** What failed, by its reason, and how it went when it ran again. */
export function FailedJobs({
  groups,
  onRunAgain,
  onLook,
  asked = [],
  disabled = false,
  title = "Failed",
  loading = false,
  error,
  onRetry,
  now: fixedNow,
  className,
}: FailedJobsProps) {
  const now = useNow(true, fixedNow);
  const inBrowser = useInBrowser();
  const root = useRef<HTMLElement>(null);
  useEffect(() => walkReasons(root.current!), []);
  /** The reasons that somebody wants to read in full. */
  const [whole, setWhole] = useState<readonly string[]>([]);
  const [limit, setLimit] = useState(REASONS_AT_ONCE);
  const total = groups.reduce((sum, { count }) => sum + count, 0);
  return (
    <section
      ref={root}
      className={cx(failedClass.root, className)}
      data-brick="failed-jobs"
      aria-label={title}
    >
      <header className={failedClass.head}>
        <h2 className={failedClass.title}>{title}</h2>
        {total > 0 && !loading && !error ? (
          <p className={failedClass.total}>{plural(total, "job")}</p>
        ) : null}
      </header>
      {error ? (
        <Notice
          alert
          title="Could not load what failed"
          text={error}
          action={onRetry ? <Button onClick={onRetry}>Try again</Button> : null}
        />
      ) : loading ? (
        <div role="status">
          <span className="sr-only">Loading what failed</span>
          {[0, 1].map((index) => (
            <div key={index} className={failedClass.waiting}>
              <div className={failedClass.loading} />
            </div>
          ))}
        </div>
      ) : groups.length === 0 ? (
        <Notice title="Nothing failed" />
      ) : (
        <ul>
          {groups.slice(0, limit).map((group) => {
            const { reason, count, hopeless } = group;
            const isAsked = asked.includes(reason);
            const isOff = disabled || isAsked;
            const isShort = isLongReason(group) && !whole.includes(reason);
            return (
              <li key={reason} className={failedClass.group}>
                <div className={failedClass.line}>
                  <h3
                    tabIndex={-1}
                    className={cx(
                      failedClass.reason,
                      isShort && failedClass.short,
                    )}
                  >
                    {reasonText(group, whole.includes(reason))}
                  </h3>
                  <span
                    className={failedClass.count}
                    data-some={count > 0 || undefined}
                  >
                    {formatCount(count)}
                  </span>
                </div>
                {isShort ? (
                  <div className={failedClass.whole}>
                    <Button
                      variant="ghost"
                      size="text"
                      data-whole=""
                      onClick={() => setWhole([...whole, reason])}
                    >
                      Show all of it
                    </Button>
                  </div>
                ) : null}
                <p className={failedClass.text}>
                  {groupText(group, now, inBrowser)}
                </p>
                {count > 0 && (onRunAgain || onLook) ? (
                  <div className={failedClass.actions}>
                    {onRunAgain && !hopeless ? (
                      <Button
                        variant={stillFails(group, now) ? "outline" : "primary"}
                        aria-disabled={isOff || undefined}
                        onClick={() => !isOff && onRunAgain(reason)}
                      >
                        {isAsked ? ASKED : againText(group)}
                      </Button>
                    ) : null}
                    {onLook ? (
                      <Button onClick={() => onLook(reason)}>
                        {lookText(group)}
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {!error && !loading && groups.length > limit ? (
        <div className={failedClass.more}>
          <Button
            variant="ghost"
            data-more=""
            onClick={() => setLimit(limit + REASONS_AT_ONCE)}
          >
            {`Show more of the ${plural(groups.length - limit, "other reason")}`}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
