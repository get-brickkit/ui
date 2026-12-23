"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { errorMessage } from "../core/format";
import {
  bucketRequests,
  clearFilters,
  errorRate,
  filterGroups,
  filterRequests,
  hasFilters,
  historyOf,
  medianDuration,
  NO_FILTERS,
  outcomeOf,
  slowDuration,
  type ApiRequest,
  type RequestLogLine,
  type RequestSort,
} from "../core/requests";
import { chartRange } from "../core/window";
import { requestFeed } from "../core/requests-example";
import { BARE, requestsScreenClass } from "../core/requests-screen-styles";
import type { TraceSpan } from "../core/spans";
import { cx } from "../core/styles";
import { FilterPanel } from "./filter-panel";
import { MetricCard } from "./metric-card";
import { RequestDetails } from "./request-details";
import { RequestLog } from "./request-log";
import { TraceWaterfall } from "./trace-waterfall";
import { TrafficChart } from "./traffic-chart";

export type RequestsScreenProps = {
  /** Stops at what is there now. */
  paused?: boolean | undefined;
  /** Classes for the outer box, for its size or to take its frame away. */
  className?: string | undefined;
};

/** The chart shows the last 48 of these, which is twelve minutes. */
const BUCKET_MS = 15_000;
const BUCKETS = 48;
/** Points in the history of a card. */
const POINTS = 24;

const never = () => () => {};
/** The newest request that failed, to have something to look at. */
const firstChoice = () =>
  requestFeed.first.requests.findLast((each) => outcomeOf(each) === "server") ??
  null;

/** Requests as they come in, with the trace and the logs of the one you choose. */
export function RequestsScreen({
  paused = false,
  className,
}: RequestsScreenProps) {
  const live = useSyncExternalStore(
    paused ? never : requestFeed.subscribe,
    requestFeed.get,
    () => requestFeed.first,
  );
  // Another screen can move the feed on while this one holds still.
  const [held, setHeld] = useState(paused ? live : null);
  if (paused !== (held !== null)) setHeld(paused ? live : null);
  const { now, requests } = held ?? live;
  const [filters, setFilters] = useState(NO_FILTERS);
  const [sort, setSort] = useState<RequestSort>("newest");
  const [chosen, setChosen] = useState<ApiRequest | null>(firstChoice);
  // It may have finished since, or have left the list.
  const selected = requests.find(({ id }) => id === chosen?.id) ?? chosen;
  const trace = useTrace(selected);

  const view = useMemo(() => {
    // It moves on with `now`, and holds still while a window is chosen.
    const range = chartRange(now, BUCKET_MS, BUCKETS, filters.window);
    const all = filterRequests(requests, { ...NO_FILTERS, window: range });
    const shown = filterRequests(all, filters);
    const over = (measure: typeof errorRate) => ({
      value: measure(shown),
      history: historyOf(shown, range, POINTS, measure),
    });
    return {
      shown,
      total: all.length,
      // The chart shows all of the time, also outside of the window.
      buckets: bucketRequests(
        filterRequests(all, filters, "window"),
        range,
        BUCKET_MS,
      ),
      groups: filterGroups(all, filters, requestFeed.known),
      errors: over(errorRate),
      median: over(medianDuration),
      slow: over(slowDuration),
    };
  }, [now, requests, filters]);

  return (
    <div className={cx(requestsScreenClass.root, className)}>
      <div className={requestsScreenClass.grid}>
        <div className={requestsScreenClass.traffic}>
          <TrafficChart
            buckets={view.buckets}
            bucketMs={BUCKET_MS}
            window={filters.window}
            onWindowChange={(window) => setFilters({ ...filters, window })}
            live={!paused}
            className={`${BARE} h-full`}
          />
        </div>
        <div className={requestsScreenClass.log}>
          <RequestLog
            requests={view.shown}
            total={view.total}
            sort={sort}
            onSortChange={setSort}
            selectedId={selected?.id}
            onSelect={(id) =>
              setChosen(requests.find((each) => each.id === id) ?? null)
            }
            resetKey={filters}
            onClearFilters={
              hasFilters(filters)
                ? () => setFilters(clearFilters(filters))
                : undefined
            }
            className={BARE}
          />
        </div>
        <div className={requestsScreenClass.filters}>
          <FilterPanel
            groups={view.groups}
            filters={filters}
            onFiltersChange={setFilters}
            className={BARE}
          />
        </div>
        <div className={requestsScreenClass.trace}>
          <TraceWaterfall
            key={selected?.id}
            spans={trace.spans}
            loading={trace.loading}
            error={trace.error}
            label={
              selected ? `${selected.method} ${selected.route}` : undefined
            }
            className={BARE}
          />
        </div>
        <div className={requestsScreenClass.details}>
          <RequestDetails
            request={selected}
            logs={trace.logs}
            loading={trace.loading}
            error={trace.error}
            className={BARE}
          />
        </div>
        <div className={requestsScreenClass.card}>
          <MetricCard
            label="Error rate"
            unit="rate"
            tone="bad"
            className={BARE}
            {...view.errors}
          />
        </div>
        <div className={requestsScreenClass.card}>
          <MetricCard
            label="Median duration"
            unit="duration"
            className={BARE}
            {...view.median}
          />
        </div>
        <div className={requestsScreenClass.card}>
          <MetricCard
            label="Slowest 5%"
            unit="duration"
            className={BARE}
            {...view.slow}
          />
        </div>
      </div>
    </div>
  );
}

type Trace = {
  id: string | null;
  spans: TraceSpan[];
  logs: RequestLogLine[];
  error: string | null;
};
const NO_TRACE: Trace = { id: null, spans: [], logs: [], error: null };

/** The spans and logs of the chosen request. Those of another one never show. */
function useTrace(request: ApiRequest | null) {
  const [trace, setTrace] = useState(NO_TRACE);
  const id = request?.id ?? null;
  const startedAt = request?.startedAt ?? null;
  // A running request has more to say once it is done.
  const done = request?.durationMs ?? null;
  useEffect(() => {
    if (!request) return;
    let current = true;
    requestFeed.open(request).then(
      (found) => current && setTrace({ ...NO_TRACE, ...found, id }),
      (error: unknown) =>
        current && setTrace({ ...NO_TRACE, id, error: errorMessage(error) }),
    );
    return () => {
      current = false;
    };
    // The same request can come as another object each time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, startedAt, done]);
  return trace.id === id
    ? { ...trace, loading: false }
    : { ...NO_TRACE, loading: true };
}
