import { Schema } from "effect";
import { Component, UiSchema } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";
import { plotClass } from "../core/chart-styles";
import { formatMoment } from "../core/format";
import { bucketText, OUTCOME_LABEL } from "../core/requests";
import { panelHead } from "../core/styles";
import { legendOf, readTraffic, STACK } from "../core/traffic";
import { OUTCOME_BAR, trafficClass } from "../core/traffic-styles";
import { followPlot, PLOT_AT_REST } from "../core/window";
import { Button } from "./button";
import { Notice } from "./notice";
import { nowWhile } from "./now";
import { TrafficBucket } from "./request-schema";
import { calmTexture } from "./textures";
import { windowPlot } from "./window-plot";
import { ChosenWindow, PlotInput, plotFields } from "./window-schema";

export const TrafficChartProps = Schema.Struct({
  /** The counts for each stretch of time, oldest first. `bucketRequests` makes them. */
  buckets: Schema.Array(TrafficBucket),
  /** How long one bucket is, in milliseconds. */
  bucketMs: Schema.Number,
  /** The chosen window, or null for all of the time. Get the buckets for `chartRange`, and the chart holds still while there is one. */
  window: Schema.optional(Schema.NullOr(ChosenWindow)),
  /** Lets somebody choose a window, which sends `RequestedWindow`. Without it the chart only shows. */
  canChoose: Schema.optional(Schema.Boolean),
  /** The last bucket is still filling, so the axis ends with "now". */
  live: Schema.optional(Schema.Boolean),
  /** The heading. */
  title: Schema.optional(Schema.String),
  /** Shows a placeholder while the counts load. */
  loading: Schema.optional(Schema.Boolean),
  /** Says why the counts could not be loaded. */
  error: Schema.optional(Schema.NullOr(Schema.String)),
  /** Adds a button to load them again, which sends `RequestedRetry`. */
  canRetry: Schema.optional(Schema.Boolean),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});
type Props = typeof TrafficChartProps.Type;

export const TrafficChartEvents = UiSchema.TaggedEnum({
  /** Somebody chooses a window, again and again while they drag. Null when they clear it. */
  RequestedWindow: { window: Schema.NullOr(ChosenWindow) },
  /** Somebody wants to load the counts again. */
  RequestedRetry: {},
});

const TrafficChartMessage = UiSchema.TaggedEnum({
  TickedClock: { now: Schema.Number },
  /** Somebody did something on the bars. */
  TouchedPlot: { input: PlotInput },
  RemovedBars: {},
  ClickedBack: {},
  ClearedWindow: {},
  ClickedRetry: {},
});

const TrafficChartModel = Schema.Struct({
  now: Schema.NullOr(Schema.Number),
  ...plotFields(TrafficBucket),
  /** The button that clears the window was pressed. */
  cleared: Schema.Boolean,
});
type Model = typeof TrafficChartModel.Type;

const EndEdge = Html.ref("TrafficChartEnd", "div");

const TrafficChartDef = Html.component({
  name: "TrafficChart",
  props: TrafficChartProps,
  model: TrafficChartModel,
  message: TrafficChartMessage,
  events: TrafficChartEvents,
  /** More controls, after the legend. */
  slots: ["actions"],
  restore: false,
});

const chartOf = ({ buckets, bucketMs, window = null }: Props) => ({
  buckets,
  bucketMs,
  window,
});
const ask = (window: typeof ChosenWindow.Type | null) =>
  TrafficChartEvents.RequestedWindow({ window });
const BARS = STACK.map((outcome) => [outcome, OUTCOME_BAR[outcome]] as const);

const chart = TrafficChartDef.fragment((h, model: Model) => {
  const { canChoose = false, live = false } = h.props;
  const { bucketMs, window } = chartOf(h.props);
  const { active, pressed } = model;
  const buckets = pressed ?? h.props.buckets;
  const traffic = readTraffic(buckets, bucketMs, window);
  const { count, axisMs, first } = traffic;
  const inBrowser = model.now !== null;
  const time = (at: number) => (inBrowser ? formatMoment(at, axisMs) : "");
  // While somebody draws a window, its own times matter and not one bucket.
  const shown =
    active === null || (pressed && window) ? undefined : buckets[active];
  return [
    h.p
      .class(trafficClass.total)
      // A long number gets smaller, so it stays on one line.
      .style({ "--length": String(traffic.total.length) })
      .children(
        `${traffic.total} `,
        h.span.class(trafficClass.caption).children(traffic.caption),
      ),
    windowPlot(h, {
      chart: chartOf(h.props),
      state: model,
      canChoose,
      stack: BARS,
      top: traffic.top,
      textOf: bucketText,
      time,
      empty: traffic.empty ? "No requests in this time" : null,
      className: trafficClass.plot,
      endRef: EndEdge,
      onInput: (input) => TrafficChartMessage.TouchedPlot({ input }),
    }),
    h.div.class(plotClass.axis).children(
      h.span
        .class(trafficClass.readout)
        .children(
          shown
            ? time(shown.at)
            : window
              ? inBrowser &&
                `${time(window.from)} to ${time(window.to)}${live ? ", held" : ""}`
              : count > 0
                ? time(first)
                : "",
          shown && window ? ` ${bucketText(shown)}` : "",
        ),
      window
        ? Button(h, { variant: "ghost", size: "text" })
            .on("click", TrafficChartMessage.ClickedBack())
            .children(live ? "Back to live" : "Show all of it")
        : shown
          ? h.span.class(trafficClass.readout).children(bucketText(shown))
          : [
              canChoose && count > 0 ? h.span("Drag to zoom in") : null,
              h.span(
                live && !pressed ? "now" : count > 0 ? time(traffic.last) : "",
              ),
            ],
    ),
  ];
});

const placeholder = <M>(h: Html.H<M>) =>
  h.div
    .class("contents")
    .attr("role", "status")
    .children(
      h.span.class("sr-only").children("Loading the traffic"),
      h.div
        .class(trafficClass.total)
        .children(h.span.class(trafficClass.totalLoading)),
      h.div
        .class(plotClass.root, plotClass.still, trafficClass.plot)
        .children(h.span.class(plotClass.loading)),
      h.div.class(plotClass.axis),
    );

/** Requests over time by outcome, and the window of time to look at. */
export const TrafficChart = TrafficChartDef.make({
  init: () => ({ now: null, ...PLOT_AT_REST, cleared: false }),
  // The bars are gone with the press on them, which then never ends.
  onPropsChange: ({ loading, error, window }, before) =>
    loading || error
      ? TrafficChartMessage.RemovedBars()
      : before.window && !window
        ? TrafficChartMessage.ClearedWindow()
        : undefined,
  update: {
    TickedClock: ($, { now }) => $.evolve({ now }),
    TouchedPlot: ($, { input }) => {
      const next = followPlot($.model, input, chartOf($.props));
      if (!next) return $.model;
      const step = $.set({ ...$.model, ...next.state });
      return next.asked === undefined ? step : step.emit(ask(next.asked));
    },
    RemovedBars: ($) => {
      const { pressed, active, cleared } = $.model;
      // Without a window it is done, and the next one that goes is not this one.
      const done = cleared && !$.props.window;
      return pressed || active !== null || done
        ? $.set({ ...$.model, ...PLOT_AT_REST, cleared: cleared && !done })
        : $.model;
    },
    ClickedBack: ($) => $.evolve({ cleared: true }).emit(ask(null)),
    // The button that cleared it went away, and the focus would go with it.
    ClearedWindow: ($) =>
      $.model.cleared
        ? $.evolve({ cleared: false }).run(
            HtmlCommand.focus(EndEdge, () => Component.noop, {
              preventScroll: true,
            }),
          )
        : $.model,
    ClickedRetry: ($) => $.emit(TrafficChartEvents.RequestedRetry()),
  },
  // Once, because only a browser knows what time a moment is there.
  subscriptions: () => [
    nowWhile(false, (now) => TrafficChartMessage.TickedClock({ now })),
  ],
  view: (h, model) => {
    const {
      title = "Requests",
      loading = false,
      error,
      canRetry = false,
      className,
    } = h.props;
    return h.section
      .class(trafficClass.root, className)
      .style(calmTexture)
      .attrs({ "data-brick": "traffic-chart", "aria-label": title })
      .children(
        h.header
          .class(panelHead.root)
          .children(
            h.h2.class(panelHead.title).children(title),
            h.div
              .class(trafficClass.legend)
              .children(
                legendOf(model.pressed ?? h.props.buckets).map((outcome) =>
                  h.span
                    .key(outcome)
                    .class(trafficClass.legendItem)
                    .children(
                      h.i
                        .class(trafficClass.swatch, OUTCOME_BAR[outcome])
                        .attr("aria-hidden", "true"),
                      OUTCOME_LABEL[outcome],
                    ),
                ),
              ),
            h.slots.actions,
          ),
        error
          ? h.div.class("grid flex-1 place-items-center").children(
              Notice(h, {
                alert: true,
                title: "Could not load the traffic",
                text: error,
                action: canRetry
                  ? [
                      Button(h)
                        .on("click", TrafficChartMessage.ClickedRetry())
                        .children("Try again"),
                    ]
                  : [],
              }),
            )
          : loading
            ? placeholder(h)
            : chart(h, model),
      );
  },
});
