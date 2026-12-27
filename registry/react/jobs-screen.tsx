"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import { errorMessage } from "../core/format";
import {
  findJobs,
  isLongTitle,
  jobsAhead,
  jobsHeadline,
  lastsText,
  type JobState,
} from "../core/jobs";
import { jobsFeed } from "../core/jobs-example";
import {
  askedAction,
  askedOf,
  requestKey,
  type JobsRequest,
} from "../core/jobs-feed";
import { BARE, jobsScreenClass, ON_ROW } from "../core/jobs-screen-styles";
import { cx } from "../core/styles";
import { FailedJobs } from "./failed-jobs";
import { JobDetails } from "./job-details";
import { JobList } from "./job-list";
import { JobSchedule } from "./job-schedule";
import { QueueOverview } from "./queue-overview";
import { useNow } from "./use-now";

export type JobsScreenProps = {
  /** Stops at what is there now. */
  paused?: boolean | undefined;
  /** Classes for the outer box, for its size or to take its frame away. */
  className?: string | undefined;
};

const never = () => () => {};
/** A job that is tried again, to have something to look at. */
const firstOpen = (): string | null =>
  jobsFeed.first.jobs.find(({ state }) => state === "retrying")?.id ?? null;

/** Which queues are behind, what every job is doing, and what failed. */
export function JobsScreen({ paused = false, className }: JobsScreenProps) {
  const live = useSyncExternalStore(
    paused ? never : jobsFeed.subscribe,
    jobsFeed.get,
    () => jobsFeed.first,
  );
  // Another screen can move the feed on while this one holds still.
  const [held, setHeld] = useState(paused ? live : null);
  if (paused !== (held !== null)) setHeld(paused ? live : null);
  const {
    now,
    disconnectedAt,
    queues,
    jobs,
    counts,
    queueCounts,
    failures,
    schedules,
  } = held ?? live;
  const isStill = paused || live === jobsFeed.first;
  const loading = live === jobsFeed.first && queues.length === 0;
  // What the server did would not show while the screen holds still.
  const isOff = paused || disconnectedAt !== null;
  const clock = useNow(true, isStill ? now : undefined);
  // Without a connection the numbers stay at the time that they are from.
  const at = isStill || isOff ? now : undefined;

  const [queue, setQueue] = useState<string | null>(null);
  const [state, setState] = useState<JobState | null>(null);
  const [search, setSearch] = useState("");
  const [reason, setReason] = useState<string | null>(null);
  const [openId, setOpenId] = useState(firstOpen);
  const [asked, setAsked] = useState<readonly string[]>([]);
  const [refused, setRefused] = useState<string | null>(null);

  const isNarrowed = queue !== null || reason !== null || search.trim() !== "";
  const found = useMemo(
    () => (isNarrowed ? findJobs(jobs, search, queue, reason, openId) : jobs),
    [jobs, search, queue, reason, openId, isNarrowed],
  );
  const show = (next: {
    queue?: string | null;
    state?: JobState | null;
    search?: string;
    reason?: string;
  }) => {
    setOpenId(null);
    if (next.queue !== undefined) setQueue(next.queue);
    if (next.state !== undefined) setState(next.state);
    if (next.search !== undefined) setSearch(next.search);
    // A search is among the jobs of a reason, and anything else leaves it.
    else setReason(next.reason ?? null);
  };
  /** Says "Asked" until the server has answered. The next snapshot has the result. */
  const ask = async (request: JobsRequest) => {
    const key = requestKey(request);
    if (asked.includes(key)) return;
    setAsked((all) => [...all, key]);
    setRefused(null);
    try {
      await jobsFeed.ask(request);
    } catch (error) {
      setRefused(errorMessage(error));
    } finally {
      setAsked((all) => all.filter((each) => each !== key));
    }
  };

  const headline = loading
    ? { title: "Loading the queues", text: "", said: "Loading the queues" }
    : jobsHeadline(
        { queues, jobs, failures, stepMs: jobsFeed.stepMs, disconnectedAt },
        clock,
      );
  const open = openId === null ? null : jobs.find(({ id }) => id === openId);
  const ahead = open?.state === "waiting" ? jobsAhead(jobs, open) : null;
  const bars = Math.max(0, ...queues.map(({ history }) => history.length));

  return (
    <div className={cx(jobsScreenClass.root, className)}>
      <div className={jobsScreenClass.grid}>
        <header className={`${jobsScreenClass.head} ${jobsScreenClass.wide}`}>
          <h2
            className={jobsScreenClass.title}
            data-long={isLongTitle(headline.title) || undefined}
          >
            {headline.title}
          </h2>
          <p className="sr-only" aria-live="polite">
            {headline.said}
          </p>
          <p className={jobsScreenClass.text}>{headline.text}</p>
          <p role="alert" className={jobsScreenClass.refused}>
            {refused === null ? null : `That did not work. ${refused}`}
          </p>
        </header>
        <QueueOverview
          queues={queues}
          historyLabel={`Waiting, the last ${lastsText(bars * jobsFeed.stepMs)}`}
          chosen={queue}
          onChoose={(name) => show({ queue: name })}
          onPause={(name, pause) =>
            void ask({ type: "queue", name, paused: pause })
          }
          asked={askedOf(asked, "queue")}
          disabled={isOff}
          loading={loading}
          now={at}
          className={`${BARE} ${jobsScreenClass.wide}`}
        />
        <JobList
          jobs={found}
          counts={
            reason !== null || search.trim() !== ""
              ? undefined
              : queue === null
                ? counts
                : queueCounts[queue]
          }
          state={state}
          onStateChange={(next) => show({ state: next })}
          search={search}
          onSearchChange={(text) => show({ search: text })}
          queue={queue}
          reason={reason}
          onShowAll={
            isNarrowed || state !== null
              ? () => {
                  show({ queue: null, state: null });
                  setSearch("");
                }
              : undefined
          }
          openId={openId}
          onOpenChange={setOpenId}
          detail={
            open ? (
              <JobDetails
                key={open.id}
                job={open}
                ahead={ahead}
                onAction={(action) =>
                  void ask({ type: "job", id: open.id, action })
                }
                asked={askedAction(asked, open.id)}
                disabled={isOff}
                now={at}
                className={ON_ROW}
              />
            ) : null
          }
          loading={loading}
          now={at}
          className={BARE}
        />
        <div className={jobsScreenClass.side}>
          <FailedJobs
            groups={failures}
            onRunAgain={(failed) =>
              void ask({ type: "failed", reason: failed })
            }
            onLook={(wanted) => {
              show({ queue: null, state: "failed", reason: wanted });
              setSearch("");
            }}
            asked={askedOf(asked, "failed")}
            disabled={isOff}
            loading={loading}
            now={at}
            className={BARE}
          />
          <JobSchedule
            schedules={schedules}
            onRun={(id, missedAt) =>
              void ask({ type: "schedule", id, missedAt })
            }
            asked={askedOf(asked, "schedule")}
            disabled={isOff}
            loading={loading}
            now={at}
            className={BARE}
          />
        </div>
      </div>
    </div>
  );
}
