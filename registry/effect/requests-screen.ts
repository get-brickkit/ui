import { Effect, Queue, Schema, Stream } from "effect";
import { Subscription, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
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
  type ApiRequest as Request,
  type RequestFilters as Filters,
} from "../core/requests";
import { chartRange } from "../core/window";
import type { RequestSnapshot } from "../core/request-feed";
import { requestFeed } from "../core/requests-example";
import { BARE, requestsScreenClass } from "../core/requests-screen-styles";
import { FilterPanel } from "./filter-panel";
import { MetricCard } from "./metric-card";
import { remember } from "./remember";
import { RequestDetails } from "./request-details";
import { RequestLog } from "./request-log";
import {
  ApiRequest,
  RequestFilters,
  RequestLogLine,
  RequestSort,
  TraceSpan,
} from "./request-schema";
import { ChosenWindow } from "./window-schema";
import { TraceWaterfall } from "./trace-waterfall";
import { TrafficChart } from "./traffic-chart";

export const RequestsScreenProps = Schema.Struct({
  /** Stops at what is there now. */
  paused: Schema.optional(Schema.Boolean),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});

/** The chart shows the last 48 of these, which is twelve minutes. */
const BUCKET_MS = 15_000;
const BUCKETS = 48;
/** Points in the history of a card. */
const POINTS = 24;

const Trace = Schema.Struct({
  id: Schema.String,
  spans: Schema.Array(TraceSpan),
  logs: Schema.Array(RequestLogLine),
  error: Schema.NullOr(Schema.String),
});

const RequestsScreenMessage = UiSchema.TaggedEnum({
  ReceivedRequests: {
    now: Schema.Number,
    requests: Schema.Array(ApiRequest),
  },
  OpenedTrace: { trace: Trace },
  ChangedFilters: { filters: RequestFilters },
  ChangedWindow: { window: Schema.NullOr(ChosenWindow) },
  ClearedFilters: {},
  PickedSort: { sort: RequestSort },
  ChoseRequest: { id: Schema.String },
});

const receive = ({ now, requests }: RequestSnapshot) =>
  RequestsScreenMessage.ReceivedRequests({ now, requests });

const followFeed = Subscription.make("feed", [], () =>
  Stream.callback<typeof RequestsScreenMessage.Type>((queue) =>
    Effect.acquireRelease(
      Effect.sync(() =>
        requestFeed.subscribe(() =>
          Queue.offerUnsafe(queue, receive(requestFeed.get())),
        ),
      ),
      (stop) => Effect.sync(stop),
    ),
  ),
);

/** Loads the spans and logs of a request. Choosing another one stops it. */
const openTrace = (request: Request) =>
  // A running request has more to say once it is done.
  Subscription.make(
    "trace",
    [request.id, request.startedAt, request.durationMs],
    ([id]) =>
      Stream.fromEffect(
        Effect.tryPromise({
          try: () => requestFeed.open(request),
          catch: errorMessage,
        }).pipe(
          Effect.match({
            onSuccess: (found) => ({ id, error: null, ...found }),
            onFailure: (error) => ({ id, error, spans: [], logs: [] }),
          }),
          Effect.map((trace) => RequestsScreenMessage.OpenedTrace({ trace })),
        ),
      ),
  );

const selectedIn = (
  requests: readonly Request[],
  chosen: Request | null,
): Request | null =>
  // It may have finished since, or have left the list.
  requests.find(({ id }) => id === chosen?.id) ?? chosen;

const viewOf = remember(
  (requests: readonly Request[], now: number, filters: Filters) => {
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
  },
);

/** Requests as they come in, with the trace and the logs of the one you choose. */
export const RequestsScreen = Html.component({
  name: "RequestsScreen",
  props: RequestsScreenProps,
  model: Schema.Struct({
    now: Schema.Number,
    requests: Schema.Array(ApiRequest),
    filters: RequestFilters,
    sort: RequestSort,
    chosen: Schema.NullOr(ApiRequest),
    trace: Schema.NullOr(Trace),
  }),
  message: RequestsScreenMessage,
}).make({
  init: ($) => {
    // Paused, nothing brings the newer ones, and another screen may have them.
    const { now, requests } = $.props.paused
      ? requestFeed.get()
      : requestFeed.first;
    return {
      now,
      requests,
      filters: NO_FILTERS,
      sort: "newest",
      // The newest request that failed, to have something to look at.
      chosen: requests.findLast((each) => outcomeOf(each) === "server") ?? null,
      trace: null,
    };
  },
  update: {
    ReceivedRequests: ($, { now, requests }) =>
      $.set({ ...$.model, now, requests }),
    OpenedTrace: ($, { trace }) => $.set({ ...$.model, trace }),
    ChangedFilters: ($, { filters }) => $.evolve({ filters }),
    ChangedWindow: ($, { window }) =>
      $.evolve({ filters: (filters) => ({ ...filters, window }) }),
    ClearedFilters: ($) => $.evolve({ filters: clearFilters }),
    PickedSort: ($, { sort }) => $.evolve({ sort }),
    ChoseRequest: ($, { id }) =>
      $.set({
        ...$.model,
        chosen: $.model.requests.find((each) => each.id === id) ?? null,
      }),
  },
  subscriptions: ({ model, props }) => {
    const selected = selectedIn(model.requests, model.chosen);
    return [!props.paused && followFeed, selected && openTrace(selected)];
  },
  view: (h, { now, requests, filters, sort, chosen, trace: opened }) => {
    const { paused = false, className } = h.props;
    const view = viewOf(requests, now, filters);
    const selected = selectedIn(requests, chosen);
    // The trace of another request never shows.
    const trace = opened?.id === selected?.id ? opened : null;
    const loading = selected !== null && trace === null;
    const card = (name: string) =>
      h.div.key(name).class(requestsScreenClass.card);

    return h.div.class(requestsScreenClass.root, className).children(
      h.div.class(requestsScreenClass.grid).children(
        h.div
          .key("traffic")
          .class(requestsScreenClass.traffic)
          .children(
            TrafficChart(h, {
              props: {
                buckets: view.buckets,
                bucketMs: BUCKET_MS,
                window: filters.window,
                canChoose: true,
                live: !paused,
                className: `${BARE} h-full`,
              },
              onEmit: {
                RequestedWindow: ({ window }) =>
                  RequestsScreenMessage.ChangedWindow({ window }),
                RequestedRetry: () => undefined,
              },
            }),
          ),
        h.div
          .key("log")
          .class(requestsScreenClass.log)
          .children(
            RequestLog(h, {
              props: {
                requests: view.shown,
                total: view.total,
                sort,
                selectedId: selected?.id,
                canSelect: true,
                resetKey: filters,
                canClearFilters: hasFilters(filters),
                className: BARE,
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
          ),
        h.div
          .key("filters")
          .class(requestsScreenClass.filters)
          .children(
            FilterPanel(h, {
              props: { groups: view.groups, filters, className: BARE },
              onEmit: {
                RequestedFilters: (event) =>
                  RequestsScreenMessage.ChangedFilters({
                    filters: event.filters,
                  }),
                RequestedRetry: () => undefined,
              },
            }),
          ),
        h.div
          .key("trace")
          .class(requestsScreenClass.trace)
          .children(
            TraceWaterfall(h, {
              key: selected?.id ?? "none",
              props: {
                spans: trace?.spans ?? [],
                loading,
                error: trace?.error,
                label: selected
                  ? `${selected.method} ${selected.route}`
                  : undefined,
                className: BARE,
              },
            }),
          ),
        h.div
          .key("details")
          .class(requestsScreenClass.details)
          .children(
            RequestDetails(h, {
              props: {
                request: selected,
                logs: trace?.logs,
                loading,
                error: trace?.error,
                className: BARE,
              },
            }),
          ),
        card("errors").children(
          MetricCard(h, {
            key: "errors",
            props: {
              label: "Error rate",
              unit: "rate",
              tone: "bad",
              className: BARE,
              ...view.errors,
            },
          }),
        ),
        card("median").children(
          MetricCard(h, {
            key: "median",
            props: {
              label: "Median duration",
              unit: "duration",
              className: BARE,
              ...view.median,
            },
          }),
        ),
        card("slow").children(
          MetricCard(h, {
            key: "slow",
            props: {
              label: "Slowest 5%",
              unit: "duration",
              className: BARE,
              ...view.slow,
            },
          }),
        ),
      ),
    );
  },
});
