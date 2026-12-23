import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { formatClock, formatLatency } from "../core/format";
import { responseClass } from "../core/response-chart-styles";
import { historyPieces, PLOT } from "../core/series";
import {
  beganText,
  everyText,
  readResponse,
  responseText,
} from "../core/uptime";
import { Button } from "./button";
import { Notice } from "./notice";
import { nowWhile } from "./now";
import { calmTexture } from "./textures";
import { ResponsePoint } from "./uptime-schema";

export const ResponseChartProps = Schema.Struct({
  /** How long the answers took, oldest first. `responsePoints` makes them from checks. */
  points: Schema.Array(ResponsePoint),
  /** How long one point is, in milliseconds. */
  stepMs: Schema.Number,
  /** How the service is now. `stateAt` knows when nobody can tell. */
  state: Schema.optional(Schema.Literals(["up", "slow", "down", "unknown"])),
  /** When it went down, or when it was checked last if nobody can tell. Epoch milliseconds. */
  since: Schema.optional(Schema.NullOr(Schema.Number)),
  /** How often it is checked, in milliseconds. */
  everyMs: Schema.optional(Schema.Number),
  /** Names the chart for screen readers. */
  label: Schema.optional(Schema.String),
  /** Shows a placeholder while the answers load. */
  loading: Schema.optional(Schema.Boolean),
  /** Says why the answers could not be loaded. */
  error: Schema.optional(Schema.NullOr(Schema.String)),
  /** Adds a button to load them again, which sends `RequestedRetry`. */
  canRetry: Schema.optional(Schema.Boolean),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});

export const ResponseChartEvents = UiSchema.TaggedEnum({
  /** Somebody wants to load the answers again. */
  RequestedRetry: {},
});

const ResponseChartMessage = UiSchema.TaggedEnum({
  TickedClock: { now: Schema.Number },
  ClickedRetry: {},
});

const placeholder = <M>(h: Html.H<M>) =>
  h.div
    .key("loading")
    .attr("role", "status")
    .children(
      h.span.class("sr-only").children("Loading the response times"),
      h.div
        .key("now")
        .class(responseClass.now)
        .children(h.div.class(responseClass.loadingNow)),
      h.div.key("plot").class(responseClass.loadingPlot),
      h.div.key("axis").class(responseClass.axis),
    );

/** How long a service takes to answer, with the times it did not. */
export const ResponseChart = Html.component({
  name: "ResponseChart",
  props: ResponseChartProps,
  model: Schema.Struct({ now: Schema.NullOr(Schema.Number) }),
  message: ResponseChartMessage,
  events: ResponseChartEvents,
}).make({
  init: () => ({ now: null }),
  update: {
    TickedClock: ($, { now }) => $.evolve({ now }),
    ClickedRetry: ($) => $.emit(ResponseChartEvents.RequestedRetry()),
  },
  // Once, because only a browser knows what time a moment is there.
  subscriptions: () => [
    nowWhile(false, (now) => ResponseChartMessage.TickedClock({ now })),
  ],
  view: (h, { now }) => {
    const {
      points,
      stepMs,
      state = "up",
      since = null,
      everyMs,
      label = "Response time",
      loading = false,
      error,
      canRetry = false,
      className,
    } = h.props;
    const chart = readResponse(points);
    const { headline, tone, note, end } = responseText(
      state,
      chart,
      since === null || now === null ? null : formatClock(since).slice(0, 5),
    );
    const fact = (name: string, value: string) =>
      h.div
        .key(name)
        .class(responseClass.fact)
        .children(h.dt(name), h.dd.class(responseClass.value).children(value));
    return h.section
      .class(responseClass.root, className)
      .style(calmTexture)
      .attrs({ "data-brick": "response-chart", "aria-label": label })
      .children(
        error
          ? Notice(h, {
              alert: true,
              title: "Could not load the response times",
              text: error,
              action: canRetry
                ? [
                    Button(h)
                      .on("click", ResponseChartMessage.ClickedRetry())
                      .children("Try again"),
                  ]
                : [],
            })
          : loading
            ? placeholder(h)
            : [
                h.div
                  .key("head")
                  .class(responseClass.head)
                  .children(
                    h.p
                      .key("now")
                      .class(responseClass.now, tone && responseClass[tone])
                      .children(headline),
                    h.p.key("note").class(responseClass.note).children(note),
                    h.dl
                      .key("facts")
                      .class(responseClass.facts)
                      .children(
                        chart.usual === null
                          ? null
                          : fact("Usual", formatLatency(chart.usual)),
                        chart.slow === null
                          ? null
                          : fact("Slowest 5%", formatLatency(chart.slow)),
                        everyMs === undefined
                          ? null
                          : fact("Checked every", everyText(everyMs)),
                      ),
                  ),
                h.div
                  .key("plot")
                  .class(responseClass.plot)
                  .attr("aria-hidden", "true")
                  .children(
                    historyPieces(chart.history).flatMap((piece, index) => [
                      h.div
                        .key(`area ${index}`)
                        .class(responseClass.area)
                        .style({ clipPath: piece.area })
                        .children(h.div.class(responseClass.shade)),
                      h.svg
                        .key(`line ${index}`)
                        .class(responseClass.line)
                        .attrs({
                          viewBox: `0 0 ${PLOT.width} ${PLOT.height}`,
                          preserveAspectRatio: "none",
                        })
                        .children(
                          h.path.attrs({
                            d: piece.line,
                            "vector-effect": "non-scaling-stroke",
                          }),
                        ),
                    ]),
                    chart.outages.map(({ left, width }, index) =>
                      h.div
                        .key(`outage ${index}`)
                        .class(responseClass.outage)
                        .style({ left: `${left}%`, width: `${width}%` }),
                    ),
                    chart.usual === null && chart.outages.length === 0
                      ? h.p
                          .key("empty")
                          .class(responseClass.empty)
                          .children("No checks in this time")
                      : null,
                  ),
                h.div
                  .key("axis")
                  .class(responseClass.axis)
                  .children(
                    h.span
                      .key("start")
                      .children(beganText(points.length * stepMs)),
                    h.span
                      .key("end")
                      .class(tone === "bad" ? responseClass.bad : "")
                      .children(end),
                  ),
                h.p.key("words").class("sr-only").children(chart.words(stepMs)),
              ],
      );
  },
});
