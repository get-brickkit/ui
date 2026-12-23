import { Pause, Play } from "lucide-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";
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
  slowDuration,
  type ApiRequest,
  type RequestSort,
} from "~registry/core/requests";
import { chartRange } from "~registry/core/window";
import { Button } from "~registry/react/button";
import { FilterPanel } from "~registry/react/filter-panel";
import { MetricCard } from "~registry/react/metric-card";
import { RequestDetails } from "~registry/react/request-details";
import { RequestLog } from "~registry/react/request-log";
import { TraceWaterfall } from "~registry/react/trace-waterfall";
import { TrafficChart } from "~registry/react/traffic-chart";
import {
  advance,
  BUCKET_MS,
  BUCKETS,
  firstTraffic,
  KNOWN,
  logsOf,
  moveTo,
  spansOf,
} from "./traffic";

/** Points in the history of a card. */
const POINTS = 24;
/** The hairlines between the panels are the only frames. */
const BARE = "rounded-none border-0 bg-transparent";
const SECOND = 1000;

const firstFailure = firstTraffic.requests.findLast(
  (each) => each.status === 500 && each.handler === "orders.place",
)!;

/** Six components on one stream of requests, and the hero that watches them. */
export function Wall({
  hero,
  running,
  playing,
  onPlayingChange,
  onErrorRate,
}: {
  hero: ReactNode;
  running: boolean;
  playing: boolean;
  onPlayingChange: (playing: boolean) => void;
  onErrorRate: (rate: number) => void;
}) {
  const [traffic, setTraffic] = useState(firstTraffic);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [sort, setSort] = useState<RequestSort>("newest");
  const [selected, setSelected] = useState<ApiRequest>(firstFailure);

  useEffect(() => {
    const now = Date.now();
    const moved = moveTo(firstTraffic, now);
    setTraffic(advance(moved, now));
    setSelected(moved.requests.find((each) => each.id === firstFailure.id)!);
  }, []);
  const held = filters.window?.within;
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(
      () => setTraffic((was) => advance(was, Date.now(), held)),
      SECOND / 2,
    );
    return () => clearInterval(timer);
  }, [running, held]);

  const { now } = traffic;
  const view = useMemo(() => {
    const range = chartRange(now, BUCKET_MS, BUCKETS, filters.window);
    // More of them arrive while the chart holds still.
    const requests = filterRequests(traffic.requests, {
      ...NO_FILTERS,
      window: range,
    });
    const shown = filterRequests(requests, filters);
    const over = (total: typeof errorRate) =>
      historyOf(shown, range, POINTS, total);
    return {
      shown,
      total: requests.length,
      buckets: bucketRequests(
        filterRequests(requests, filters, "window"),
        range,
        BUCKET_MS,
      ),
      groups: filterGroups(requests, filters, KNOWN),
      errors: { value: errorRate(shown), history: over(errorRate) },
      median: { value: medianDuration(shown), history: over(medianDuration) },
      slow: { value: slowDuration(shown), history: over(slowDuration) },
    };
  }, [now, traffic.requests, filters]);
  const { spans, logs } = useMemo(
    () => ({ spans: spansOf(selected), logs: logsOf(selected) }),
    [selected],
  );

  const rate = view.errors.value;
  useEffect(() => {
    if (rate !== null) onErrorRate(rate);
  }, [rate, onErrorRate]);

  return (
    <div className="wall">
      {hero}
      <div data-cell="traffic">
        <TrafficChart
          buckets={view.buckets}
          bucketMs={BUCKET_MS}
          window={filters.window}
          onWindowChange={(window) => setFilters({ ...filters, window })}
          live={playing}
          className={`${BARE} h-full`}
          actions={
            <Button
              variant="ghost"
              size="icon"
              className="-mr-1.5"
              aria-label={playing ? "Pause the traffic" : "Play the traffic"}
              onClick={() => onPlayingChange(!playing)}
            >
              {playing ? (
                <Pause aria-hidden="true" />
              ) : (
                <Play aria-hidden="true" />
              )}
            </Button>
          }
        />
      </div>
      <div data-cell="log">
        <RequestLog
          requests={view.shown}
          total={view.total}
          sort={sort}
          onSortChange={setSort}
          selectedId={selected.id}
          onSelect={(id) =>
            setSelected(
              traffic.requests.find((each) => each.id === id) ?? selected,
            )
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
      <div data-cell="filters">
        <FilterPanel
          groups={view.groups}
          filters={filters}
          onFiltersChange={setFilters}
          className={BARE}
        />
      </div>
      <div data-cell="trace">
        <TraceWaterfall
          key={selected.id}
          spans={spans}
          label={`${selected.method} ${selected.route}`}
          className={BARE}
        />
      </div>
      <div data-cell="details">
        <RequestDetails request={selected} logs={logs} className={BARE} />
      </div>
      <div data-cell="card">
        <MetricCard
          label="Error rate"
          unit="rate"
          tone="bad"
          className={BARE}
          {...view.errors}
        />
      </div>
      <div data-cell="card">
        <MetricCard
          label="Median duration"
          unit="duration"
          className={BARE}
          {...view.median}
        />
      </div>
      <div data-cell="card">
        <MetricCard
          label="Slowest 5%"
          unit="duration"
          className={BARE}
          {...view.slow}
        />
      </div>
    </div>
  );
}
