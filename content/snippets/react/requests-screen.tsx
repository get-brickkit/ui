import { useMemo, useState } from "react";
import {
  bucketRequests,
  clearFilters,
  errorRate,
  filterGroups,
  filterRequests,
  hasFilters,
  historyOf,
  NO_FILTERS,
  uniqueRequests,
  type ApiRequest,
  type RequestLogLine,
  type RequestSort,
} from "@/components/brick/core/requests";
import { chartRange } from "@/components/brick/core/window";
import type { TraceSpan } from "@/components/brick/core/spans";
import { FilterPanel } from "@/components/brick/filter-panel";
import { MetricCard } from "@/components/brick/metric-card";
import { RequestDetails } from "@/components/brick/request-details";
import { RequestLog } from "@/components/brick/request-log";
import { TraceWaterfall } from "@/components/brick/trace-waterfall";
import { TrafficChart } from "@/components/brick/traffic-chart";

const BUCKET = 15_000;

export function RequestsScreen({
  now,
  requests,
  selectedId,
  onSelect,
  trace,
}: {
  /** When `requests` was last up to date. */
  now: number;
  /** Every request you have, live or loaded. */
  requests: ApiRequest[];
  selectedId: string | null;
  /** Load the spans and logs of this request, and pass them as `trace`. */
  onSelect: (id: string) => void;
  trace: { spans: TraceSpan[]; logs: RequestLogLine[] } | null;
}) {
  const [filters, setFilters] = useState(NO_FILTERS);
  const [sort, setSort] = useState<RequestSort>("newest");

  const view = useMemo(() => {
    // It moves on with `now`, and holds still while a window is chosen.
    const range = chartRange(now, BUCKET, 48, filters.window);
    const shown = filterRequests(requests, filters);
    return {
      shown,
      total: uniqueRequests(requests).length,
      // The chart shows all of the time, also outside of the window.
      buckets: bucketRequests(
        filterRequests(requests, filters, "window"),
        range,
        BUCKET,
      ),
      groups: filterGroups(requests, filters),
      errors: errorRate(shown),
      history: historyOf(shown, range, 24, errorRate),
    };
  }, [now, requests, filters]);
  const selected = requests.findLast(({ id }) => id === selectedId) ?? null;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <TrafficChart
        buckets={view.buckets}
        bucketMs={BUCKET}
        window={filters.window}
        onWindowChange={(window) => setFilters({ ...filters, window })}
        live
      />
      <MetricCard
        label="Error rate"
        unit="rate"
        tone="bad"
        value={view.errors}
        history={view.history}
      />
      <RequestLog
        requests={view.shown}
        total={view.total}
        sort={sort}
        onSortChange={setSort}
        selectedId={selectedId}
        onSelect={onSelect}
        resetKey={filters}
        onClearFilters={
          hasFilters(filters)
            ? () => setFilters(clearFilters(filters))
            : undefined
        }
      />
      <FilterPanel
        groups={view.groups}
        filters={filters}
        onFiltersChange={setFilters}
      />
      <TraceWaterfall
        key={selectedId}
        spans={trace?.spans ?? []}
        loading={selected !== null && trace === null}
      />
      <RequestDetails
        request={selected}
        logs={trace?.logs}
        loading={selected !== null && trace === null}
      />
    </div>
  );
}
