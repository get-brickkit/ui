import { Schema } from "effect";
import { Component, UiSchema } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";
import { plotClass } from "../core/chart-styles";
import { formatMoment } from "../core/format";
import {
  LEVEL_BAR,
  LEVEL_SWATCH,
  volumeClass,
} from "../core/log-volume-styles";
import { LEVEL_LABEL, readVolume, toggleLevel } from "../core/logs";
import { followPlot, PLOT_AT_REST } from "../core/window";
import { Button } from "./button";
import { LogBucket, LogLevel } from "./log-schema";
import { Notice } from "./notice";
import { nowWhile } from "./now";
import { calmTexture } from "./textures";
import { windowPlot } from "./window-plot";
import { ChosenWindow, PlotInput, plotFields } from "./window-schema";

export const LogVolumeProps = Schema.Struct({
  /** The lines of each stretch of time by level, oldest first. `bucketLines` makes them. */
  buckets: Schema.Array(LogBucket),
  /** How long one bucket is, in milliseconds. */
  bucketMs: Schema.Number,
  /** The levels that are off. Their lines are counted, and not drawn. */
  hidden: Schema.optional(Schema.Array(LogLevel)),
  /** Lets somebody turn a level on or off, which sends `RequestedHidden`. Without it the levels only count. */
  canHide: Schema.optional(Schema.Boolean),
  /** The chosen window, or null for all of the time. Get the buckets for `chartRange`, and the chart holds still while there is one. */
  window: Schema.optional(Schema.NullOr(ChosenWindow)),
  /** Lets somebody choose a window, which sends `RequestedWindow`. Without it the chart only shows. */
  canChoose: Schema.optional(Schema.Boolean),
  /** The last bucket is still filling, so the axis ends with "now". */
  live: Schema.optional(Schema.Boolean),
  /** Shows a placeholder while the counts load. */
  loading: Schema.optional(Schema.Boolean),
  /** Says why the counts could not be loaded. */
  error: Schema.optional(Schema.NullOr(Schema.String)),
  /** Adds a button to load them again, which sends `RequestedRetry`. */
  canRetry: Schema.optional(Schema.Boolean),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});
type Props = typeof LogVolumeProps.Type;

export const LogVolumeEvents = UiSchema.TaggedEnum({
  /** Somebody turned a level on or off. It carries all the levels that are off then. */
  RequestedHidden: { hidden: Schema.Array(LogLevel) },
  /** Somebody chooses a window, again and again while they drag. Null when they clear it. */
  RequestedWindow: { window: Schema.NullOr(ChosenWindow) },
  /** Somebody wants to load the counts again. */
  RequestedRetry: {},
});

const LogVolumeMessage = UiSchema.TaggedEnum({
  TickedClock: { now: Schema.Number },
  ClickedLevel: { level: LogLevel },
  /** Somebody did something on the bars. */
  TouchedPlot: { input: PlotInput },
  RemovedBars: {},
  ClickedAll: {},
  ClearedWindow: {},
  ClickedRetry: {},
});

const LogVolumeModel = Schema.Struct({
  now: Schema.NullOr(Schema.Number),
  ...plotFields(LogBucket),
  /** The button that clears the window was pressed. */
  cleared: Schema.Boolean,
});
type Model = typeof LogVolumeModel.Type;

const EndEdge = Html.ref("LogVolumeEnd", "div");

const LogVolumeDef = Html.component({
  name: "LogVolume",
  props: LogVolumeProps,
  model: LogVolumeModel,
  message: LogVolumeMessage,
  events: LogVolumeEvents,
  /** More controls, after the levels. */
  slots: ["actions"],
  restore: false,
});

const chartOf = ({ buckets, bucketMs, window = null }: Props) => ({
  buckets,
  bucketMs,
  window,
});
const ask = (window: typeof ChosenWindow.Type | null) =>
  LogVolumeEvents.RequestedWindow({ window });

type Volume = ReturnType<typeof readVolume>;

const chart = LogVolumeDef.fragment((h, model: Model, volume: Volume) => {
  const { canChoose = false, live = false } = h.props;
  const { window } = chartOf(h.props);
  const { active, pressed } = model;
  const { count, axisMs, first, last } = volume;
  const buckets = pressed ?? h.props.buckets;
  const time = (at: number) =>
    model.now === null ? "" : formatMoment(at, axisMs);
  // While somebody draws a window, its own times matter and not one bucket.
  const shown =
    active === null || (pressed && window) ? undefined : buckets[active];
  return [
    windowPlot(h, {
      chart: chartOf(h.props),
      state: model,
      canChoose,
      stack: volume.levels.map((level) => [level, LEVEL_BAR[level]] as const),
      top: volume.top,
      textOf: volume.textOf,
      time,
      empty: volume.empty ? "No lines in this time" : null,
      className: volumeClass.plot,
      endRef: EndEdge,
      onInput: (input) => LogVolumeMessage.TouchedPlot({ input }),
    }),
    h.div
      .key("axis")
      .class(volumeClass.axis)
      .children(
        h.span
          .key("start")
          .class(window ? volumeClass.besideWindow : "")
          .children(count > 0 ? time(first) : ""),
        h.span
          .key("middle")
          .class(volumeClass.middle)
          .children(
            window
              ? [
                  h.span(
                    shown
                      ? `${time(shown.at)}  ${volume.textOf(shown)}`
                      : time(window.from) &&
                          `${time(window.from)} to ${time(window.to)}`,
                  ),
                  Button(h, { variant: "ghost", size: "text" })
                    .on("click", LogVolumeMessage.ClickedAll())
                    .children("Show all of it"),
                ]
              : shown
                ? `${time(shown.at)}  ${volume.textOf(shown)}`
                : canChoose && count > 0
                  ? "Drag to choose a time"
                  : null,
          ),
        h.span
          .key("end")
          .class(volumeClass.end, window && volumeClass.besideWindow)
          .children(
            live && !pressed && !window ? "now" : count > 0 ? time(last) : "",
          ),
      ),
  ];
});

const placeholder = <M>(h: Html.H<M>) =>
  h.div
    .key("loading")
    .attr("role", "status")
    .children(
      h.span.class("sr-only").children("Counting the lines"),
      h.div
        .key("plot")
        .class(plotClass.root, plotClass.still, volumeClass.plot)
        .children(h.span.class(plotClass.loading)),
      h.div.key("axis").class(volumeClass.axis),
    );

/** How many lines each level has, over time, and the window of time to look at. */
export const LogVolume = LogVolumeDef.make({
  init: () => ({ now: null, ...PLOT_AT_REST, cleared: false }),
  // The bars are gone with the press on them, which then never ends.
  onPropsChange: ({ loading, error, window }, before) =>
    loading || error
      ? LogVolumeMessage.RemovedBars()
      : before.window && !window
        ? LogVolumeMessage.ClearedWindow()
        : undefined,
  update: {
    TickedClock: ($, { now }) => $.evolve({ now }),
    ClickedLevel: ($, { level }) =>
      $.emit(
        LogVolumeEvents.RequestedHidden({
          hidden: toggleLevel($.props.hidden ?? [], level),
        }),
      ),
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
    ClickedAll: ($) => $.evolve({ cleared: true }).emit(ask(null)),
    // The button that cleared it went away, and the focus would go with it.
    ClearedWindow: ($) =>
      $.model.cleared
        ? $.evolve({ cleared: false }).run(
            HtmlCommand.focus(EndEdge, () => Component.noop, {
              preventScroll: true,
            }),
          )
        : $.model,
    ClickedRetry: ($) => $.emit(LogVolumeEvents.RequestedRetry()),
  },
  // Once, because only a browser knows what time a moment is there.
  subscriptions: () => [
    nowWhile(false, (now) => LogVolumeMessage.TickedClock({ now })),
  ],
  view: (h, model) => {
    const {
      bucketMs,
      hidden = [],
      canHide = false,
      loading = false,
      error,
      canRetry = false,
      className,
    } = h.props;
    const waits = loading || Boolean(error);
    const volume = readVolume(
      model.pressed ?? h.props.buckets,
      bucketMs,
      h.props.window ?? null,
      hidden,
    );
    return h.section
      .class(volumeClass.root, className)
      .style(calmTexture)
      .attrs({ "data-brick": "log-volume", "aria-label": "Lines over time" })
      .children(
        h.div
          .key("head")
          .class(volumeClass.head)
          .children(
            h.div
              .key("levels")
              .class(volumeClass.levels)
              .attrs({ role: "group", "aria-label": "Levels" })
              .children(
                volume.counts.map(({ level, on, count }) =>
                  h.button
                    .key(level)
                    .class(volumeClass.level)
                    .attrs({ type: "button", "aria-pressed": `${on}` })
                    .disabled(waits || !canHide)
                    .on("click", LogVolumeMessage.ClickedLevel({ level }))
                    .children(
                      h.i
                        .class(
                          volumeClass.swatch,
                          on ? LEVEL_SWATCH[level] : volumeClass.off,
                        )
                        .attr("aria-hidden", "true"),
                      h.b
                        .class(volumeClass.count)
                        .children(waits ? "–" : count),
                      ` ${LEVEL_LABEL[level]}`,
                    ),
                ),
              ),
            h.div
              .key("actions")
              .class(volumeClass.actions)
              .children(h.slots.actions),
          ),
        error
          ? Notice(h, {
              alert: true,
              title: "Could not count the lines",
              text: error,
              action: canRetry
                ? [
                    Button(h)
                      .on("click", LogVolumeMessage.ClickedRetry())
                      .children("Try again"),
                  ]
                : [],
            })
          : loading
            ? placeholder(h)
            : chart(h, model, volume),
      );
  },
});
