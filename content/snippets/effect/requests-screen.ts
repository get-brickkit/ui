import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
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
} from "@/components/brick/core/requests";
import { chartRange } from "@/components/brick/core/window";
import { FilterPanel } from "@/components/brick/filter-panel";
import { MetricCard } from "@/components/brick/metric-card";
import { RequestDetails } from "@/components/brick/request-details";
import { RequestLog } from "@/components/brick/request-log";
import {
  ApiRequest,
  RequestFilters,
  RequestLogLine,
  RequestSort,
  TraceSpan,
} from "@/components/brick/request-schema";
import { ChosenWindow } from "@/components/brick/window-schema";
import { TraceWaterfall } from "@/components/brick/trace-waterfall";
import { TrafficChart } from "@/components/brick/traffic-chart";

const BUCKET = 15_000;

const RequestsScreenMessage = UiSchema.TaggedEnum({
  ChangedFilters: { filters: RequestFilters },
  ChangedWindow: { window: Schema.NullOr(ChosenWindow) },
  ClearedFilters: {},
  PickedSort: { sort: RequestSort },
  ChoseRequest: { id: Schema.String },
});

export const RequestsScreenEvents = UiSchema.TaggedEnum({
  /** Load the spans and logs of this request, and pass them as `trace`. */
  RequestedSelection: { id: Schema.String },
});

export const RequestsScreen = Html.component({
  name: "RequestsScreen",
  props: Schema.Struct({
    /** When `requests` was last up to date. */
    now: Schema.Number,
    /** Every request you have, live or loaded. */
    requests: Schema.Array(ApiRequest),
    selectedId: Schema.NullOr(Schema.String),
    trace: Schema.NullOr(
      Schema.Struct({
        spans: Schema.Array(TraceSpan),
        logs: Schema.Array(RequestLogLine),
      }),
    ),
  }),
  model: Schema.Struct({ filters: RequestFilters, sort: RequestSort }),
  message: RequestsScreenMessage,
  events: RequestsScreenEvents,
}).make({
  init: () => ({ filters: NO_FILTERS, sort: "newest" }),
  update: {
    ChangedFilters: ($, { filters }) => $.evolve({ filters }),
    ChangedWindow: ($, { window }) =>
      $.evolve({ filters: (filters) => ({ ...filters, window }) }),
    ClearedFilters: ($) => $.evolve({ filters: clearFilters }),
    PickedSort: ($, { sort }) => $.evolve({ sort }),
    ChoseRequest: ($, { id }) =>
      $.emit(RequestsScreenEvents.RequestedSelection({ id })),
  },
  view: (h, { filters, sort }) => {
    const { now, requests, selectedId, trace } = h.props;
    // It moves on with `now`, and holds still while a window is chosen.
    const range = chartRange(now, BUCKET, 48, filters.window);
    const shown = filterRequests(requests, filters);
    const selected = requests.findLast(({ id }) => id === selectedId) ?? null;
    const loading = selected !== null && trace === null;

    return h.div
      .class("grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]")
      .children(
        TrafficChart(h, {
          props: {
            // The chart shows all of the time, also outside of the window.
            buckets: bucketRequests(
              filterRequests(requests, filters, "window"),
              range,
              BUCKET,
            ),
            bucketMs: BUCKET,
            window: filters.window,
            canChoose: true,
            live: true,
          },
          onEmit: {
            RequestedWindow: ({ window }) =>
              RequestsScreenMessage.ChangedWindow({ window }),
            RequestedRetry: () => undefined,
          },
        }),
        MetricCard(h, {
          props: {
            label: "Error rate",
            unit: "rate",
            tone: "bad",
            value: errorRate(shown),
            history: historyOf(shown, range, 24, errorRate),
          },
        }),
        RequestLog(h, {
          props: {
            requests: shown,
            total: uniqueRequests(requests).length,
            sort,
            selectedId,
            canSelect: true,
            resetKey: filters,
            canClearFilters: hasFilters(filters),
          },
          onEmit: {
            RequestedSort: (event) =>
              RequestsScreenMessage.PickedSort({ sort: event.sort }),
            RequestedSelection: ({ id }) =>
              RequestsScreenMessage.ChoseRequest({ id }),
            RequestedClear: () => RequestsScreenMessage.ClearedFilters(),
            RequestedRetry: () => undefined,
          },
        }),
        FilterPanel(h, {
          props: { groups: filterGroups(requests, filters), filters },
          onEmit: {
            RequestedFilters: (event) =>
              RequestsScreenMessage.ChangedFilters({ filters: event.filters }),
            RequestedRetry: () => undefined,
          },
        }),
        TraceWaterfall(h, {
          key: selectedId ?? "none",
          props: { spans: trace?.spans ?? [], loading },
        }),
        RequestDetails(h, {
          props: { request: selected, logs: trace?.logs, loading },
        }),
      );
  },
});
