import { Effect, Queue, Schema, Stream } from "effect";
import { Component, Mount, UiSchema } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";
import { fade, hatched } from "../core/dither";
import { formatMoment } from "../core/format";
import {
  bucketText,
  OUTCOME_LABEL,
  windowOf,
  type ChosenWindow as Window,
} from "../core/requests";
import { panelHead } from "../core/styles";
import {
  bucketAt,
  DENSE,
  EDGE_LABEL,
  edgeText,
  isOther,
  legendOf,
  moveDrag,
  moveEdge,
  placeIn,
  readTraffic,
  STACK,
  startDrag,
  tapped,
  type WindowEdge,
} from "../core/traffic";
import { OUTCOME_BAR, trafficClass } from "../core/traffic-styles";
import { Button } from "./button";
import { Notice } from "./notice";
import { nowWhile } from "./now";
import { ChosenWindow, TrafficBucket } from "./request-schema";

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

const Edge = Schema.Literals(["start", "end"]);
/** What a pointer does on the bars. `at` is where, in buckets from the left. */
const Gesture = Schema.Struct({
  type: Schema.Literals(["down", "move", "up", "cancel", "leave"]),
  at: Schema.Number,
  mouse: Schema.Boolean,
  edge: Schema.NullOr(Edge),
});

const TrafficChartMessage = UiSchema.TaggedEnum({
  TickedClock: { now: Schema.Number },
  MovedPointer: { gesture: Gesture },
  PressedKey: { edge: Edge, key: Schema.String },
  FocusedEdge: { edge: Edge },
  BlurredEdge: {},
  RemovedBars: {},
  ClickedBack: {},
  ClearedWindow: {},
  ClickedRetry: {},
});

const TrafficChartModel = Schema.Struct({
  now: Schema.NullOr(Schema.Number),
  /** The bucket to read out. */
  active: Schema.NullOr(Schema.Number),
  /** The buckets that were there when the press began. They stay until it ends. */
  pressed: Schema.NullOr(Schema.Array(TrafficBucket)),
  drag: Schema.NullOr(
    Schema.Struct({
      from: Schema.Number,
      grabbed: Schema.Boolean,
      moved: Schema.Boolean,
      before: Schema.NullOr(ChosenWindow),
    }),
  ),
  /** The button that clears the window was pressed. */
  cleared: Schema.Boolean,
});
type Model = typeof TrafficChartModel.Type;

const EndEdge = Html.ref("TrafficChartEnd", "div");

/** Reports pointers as places on the bars, and keeps a press to itself. */
const FollowPointer = Mount.makeStream(
  "FollowPointer",
  { args: { count: Schema.Number, canChoose: Schema.Boolean } },
  (node: HTMLElement, first, changes) =>
    Stream.callback<typeof Gesture.Type>(
      Effect.fnUntraced(function* (queue) {
        let { count, canChoose } = first;
        const listen = (event: PointerEvent) => {
          const type = event.type.replace("pointer", "");
          if (count === 0) return;
          if (type === "down") {
            if (!canChoose || event.button !== 0) return;
            node.setPointerCapture(event.pointerId);
          }
          if (type === "up" && event.pointerType !== "mouse") {
            // Now, and not after the tap, when it would put the readout away again.
            node.querySelector<HTMLElement>(":focus")?.blur();
          }
          const { edge } = (event.target as HTMLElement).dataset;
          Queue.offerUnsafe(queue, {
            type: type as (typeof Gesture.Type)["type"],
            at: placeIn(node.getBoundingClientRect(), event.clientX, count),
            mouse: event.pointerType === "mouse",
            edge: (edge as WindowEdge | undefined) ?? null,
          });
        };
        const events = [
          "pointerdown",
          "pointermove",
          "pointerup",
          "pointercancel",
          "pointerleave",
        ] as const;
        yield* Effect.acquireRelease(
          Effect.sync(() =>
            events.forEach((name) => node.addEventListener(name, listen)),
          ),
          () =>
            Effect.sync(() =>
              events.forEach((name) => node.removeEventListener(name, listen)),
            ),
        );
        yield* Stream.runForEach(changes, (next) =>
          Effect.sync(() => ({ count, canChoose } = next)),
        ).pipe(Effect.forkScoped);
      }),
    ),
);

/** Dense at the top of a bar, and thinner below, however tall the bar is. */
const calm = fade(0.86, 0.14, 86);
const texture = {
  "--calm-image": calm.maskImage,
  "--calm-position": calm.maskPosition,
  "--calm-repeat": calm.maskRepeat,
  "--calm-size": calm.maskSize,
};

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

/** The buckets on the chart, and what they say. */
const read = (props: Props, model: Model) => {
  const buckets = model.pressed ?? props.buckets;
  const window = props.window ?? null;
  return {
    buckets,
    window,
    traffic: readTraffic(buckets, props.bucketMs, window),
  };
};

const ask = (window: Window | null) =>
  TrafficChartEvents.RequestedWindow({ window });

/** Asks for the window over these buckets, unless it is the one there is. */
const choose = (
  props: Props,
  model: Model,
  chosen: readonly [start: number, end: number] | null,
) => {
  if (!chosen) return [];
  const { buckets, window } = read(props, model);
  const next = windowOf(buckets, props.bucketMs, ...chosen);
  return isOther(next, window) ? [ask(next)] : [];
};

const follow = TrafficChartDef.update("MovedPointer", ($, { gesture }) => {
  const { model, props } = $;
  const { type, at, mouse, edge } = gesture;
  const { traffic, window } = read(props, model);
  const here = bucketAt(at, traffic.count);
  switch (type) {
    case "down":
      return $.evolve({
        drag: startDrag(at, edge, traffic, window),
        pressed: props.buckets,
      });
    case "move": {
      const active = mouse || model.drag ? here : model.active;
      if (!model.drag) return $.evolve({ active });
      const { drag, chosen } = moveDrag(model.drag, at);
      return $.evolve({ active, drag }).emit(...choose(props, model, chosen));
    }
    case "up":
      return $.evolve({
        drag: null,
        pressed: null,
        active: mouse ? model.active : tapped(model.drag, here, model.active),
      });
    case "cancel": {
      // The finger went on to scroll the page.
      const step = $.evolve({ drag: null, pressed: null, active: null });
      return model.drag?.moved ? step.emit(ask(model.drag.before)) : step;
    }
    case "leave":
      return mouse && !model.drag ? $.evolve({ active: null }) : model;
  }
});

const thumb = TrafficChartDef.fragment(
  (h, model: Model, edge: WindowEdge, time: (at: number) => string) => {
    const { buckets, window, traffic } = read(h.props, model);
    const { start, end, count, outside } = traffic;
    const at = edge === "start" ? start : end;
    const slider = h.div.key(edge);
    return (edge === "end" ? slider.ref(EndEdge) : slider)
      .class(trafficClass.thumb)
      .style({ left: `${(at / count) * 100}%` })
      .attrs({
        role: "slider",
        tabindex: "0",
        "aria-label": EDGE_LABEL[edge],
        "aria-valuemin": "0",
        "aria-valuemax": String(count),
        "aria-valuenow": String(at),
        "aria-valuetext": edgeText(
          edge,
          buckets,
          h.props.bucketMs,
          traffic,
          time,
        ),
        "data-edge": edge,
        "data-idle": window === null || outside ? "true" : undefined,
      })
      .on(
        "keydown",
        ({ key, alt, ctrl, meta }) =>
          // Alt and Left is the way back in the browser.
          !(alt || ctrl || meta) &&
          (moveEdge(key, edge, traffic) || (key === "Escape" && window))
            ? TrafficChartMessage.PressedKey({ edge, key })
            : undefined,
        { preventDefault: true },
      )
      .on("focus", ({ focusVisible }) =>
        focusVisible ? TrafficChartMessage.FocusedEdge({ edge }) : undefined,
      )
      .on("blur", TrafficChartMessage.BlurredEdge());
  },
);

const percent = (part: number, whole: number) => `${(part / whole) * 100}%`;

const chart = TrafficChartDef.fragment((h, model: Model) => {
  const { canChoose = false, live = false } = h.props;
  const { buckets, window, traffic } = read(h.props, model);
  const { count, axisMs, first, start, end } = traffic;
  const { active, pressed } = model;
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
    h.div
      .key("bars")
      .class(trafficClass.plot, !canChoose && "cursor-default")
      .onMount(
        FollowPointer({ count, canChoose }).pipe(
          Mount.map((gesture) => TrafficChartMessage.MovedPointer({ gesture })),
        ),
      )
      .children(
        h.div
          .class(trafficClass.bars)
          .attr("data-dense", count > DENSE ? "true" : undefined)
          .children(
            buckets.map((bucket, index) =>
              h.div
                .key(String(bucket.at))
                .class(trafficClass.column)
                .attrs({
                  "aria-hidden": "true",
                  "data-active": index === active ? "true" : undefined,
                  "data-out":
                    index < start || index >= end ? "true" : undefined,
                })
                .children(
                  bucket.missing
                    ? h.i.class(trafficClass.noData).style(hatched)
                    : null,
                  STACK.map((outcome) =>
                    bucket[outcome] > 0
                      ? h.i
                          .key(outcome)
                          .class(trafficClass.bar, OUTCOME_BAR[outcome])
                          .style({
                            height: percent(bucket[outcome], traffic.top),
                          })
                      : null,
                  ),
                ),
            ),
          ),
        traffic.empty
          ? h.p.class(trafficClass.empty).children("No requests in this time")
          : null,
        window && end > start
          ? h.div.class(trafficClass.window).style({
              left: percent(start, count),
              width: percent(end - start, count),
            })
          : null,
        canChoose && count > 0
          ? [thumb(h, model, "start", time), thumb(h, model, "end", time)]
          : null,
      ),
    h.div.class(trafficClass.axis).children(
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
        .class(trafficClass.plot, "cursor-default")
        .children(h.span.class(trafficClass.plotLoading)),
      h.div.class(trafficClass.axis),
    );

/** Requests over time by outcome, and the window of time to look at. */
export const TrafficChart = TrafficChartDef.make({
  init: () => ({
    now: null,
    active: null,
    pressed: null,
    drag: null,
    cleared: false,
  }),
  // The bars are gone with the press on them, which then never ends.
  onPropsChange: ({ loading, error, window }, before) =>
    loading || error
      ? TrafficChartMessage.RemovedBars()
      : before.window && !window
        ? TrafficChartMessage.ClearedWindow()
        : undefined,
  update: {
    TickedClock: ($, { now }) => $.evolve({ now }),
    MovedPointer: follow,
    PressedKey: ($, { edge, key }) => {
      const { model, props } = $;
      const moved = moveEdge(key, edge, read(props, model).traffic);
      if (!moved) return $.emit(ask(null));
      return $.evolve({ active: moved.active }).emit(
        ...choose(props, model, moved.chosen),
      );
    },
    FocusedEdge: ($, { edge }) => {
      const { start, end } = read($.props, $.model).traffic;
      return $.evolve({ active: edge === "start" ? start : end - 1 });
    },
    BlurredEdge: ($) => $.evolve({ active: null }),
    RemovedBars: ($) => {
      const { pressed, active, cleared } = $.model;
      // Without a window it is done, and the next one that goes is not this one.
      const done = cleared && !$.props.window;
      return pressed || active !== null || done
        ? $.evolve({
            pressed: null,
            drag: null,
            active: null,
            cleared: cleared && !done,
          })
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
      .style(texture)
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
