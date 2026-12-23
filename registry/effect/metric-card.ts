import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { fade } from "../core/dither";
import { revealHidden } from "../core/format";
import { formatMetric, historyText, metricClass } from "../core/metric";
import { historyPieces, PLOT } from "../core/series";
import { panelHead } from "../core/styles";
import { Button } from "./button";

export const MetricCardProps = Schema.Struct({
  /** What the number is. */
  label: Schema.String,
  /** The number, or null when there is nothing to work it out from. */
  value: Schema.NullOr(Schema.Number),
  /** How it reads. A rate is from 0 to 1, and a duration is in milliseconds. */
  unit: Schema.optional(Schema.Literals(["count", "duration", "rate"])),
  /** The same number over time, oldest first. A null leaves a hole. */
  history: Schema.optional(Schema.Array(Schema.NullOr(Schema.Number))),
  /** `bad` for a number that counts failures. */
  tone: Schema.optional(Schema.Literals(["neutral", "bad"])),
  /** A few words beside the label, such as the time it covers. */
  note: Schema.optional(Schema.String),
  /** Shows a placeholder while the number loads. */
  loading: Schema.optional(Schema.Boolean),
  /** Says why the number could not be loaded. */
  error: Schema.optional(Schema.NullOr(Schema.String)),
  /** Adds a button to load it again, which sends `RequestedRetry`. */
  canRetry: Schema.optional(Schema.Boolean),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});

export const MetricCardEvents = UiSchema.TaggedEnum({
  /** Somebody wants to load the number again. */
  RequestedRetry: {},
});

const MetricCardMessage = UiSchema.TaggedEnum({ ClickedRetry: {} });

/** Dense at the line and gone at the foot. */
const shade = { ...fade(0.7, 0, 19), backgroundColor: "currentColor" };

/** One number, with a small history of it. */
export const MetricCard = Html.component({
  name: "MetricCard",
  props: MetricCardProps,
  model: Schema.Null,
  message: MetricCardMessage,
  events: MetricCardEvents,
}).make({
  init: () => null,
  update: ($) => $.emit(MetricCardEvents.RequestedRetry()),
  view: (h) => {
    const {
      label,
      value,
      unit = "count",
      history = [],
      tone = "neutral",
      note,
      loading = false,
      error,
      canRetry = false,
      className,
    } = h.props;
    const before = historyText(history, unit);
    return h.section
      .class(metricClass.root, className)
      .attrs({ "data-brick": "metric-card", "aria-label": label })
      .children(
        h.header
          .class(panelHead.root)
          .children(
            h.h2.class(panelHead.title).children(label),
            note ? h.span.class(metricClass.note).children(note) : null,
          ),
        error
          ? h.div.class("mt-auto flex flex-col items-start gap-2").children(
              h.p
                .class(metricClass.error)
                .attr("role", "alert")
                .children(`Could not load it: ${revealHidden(error)}`),
              canRetry
                ? Button(h)
                    .on("click", MetricCardMessage.ClickedRetry())
                    .children("Try again")
                : null,
            )
          : loading
            ? h.div
                .class("contents")
                .attr("role", "status")
                .children(
                  h.span
                    .class("sr-only")
                    .children(`Loading ${label.toLowerCase()}`),
                  h.div.class(metricClass.loadingPlot),
                  h.div.class(metricClass.loadingValue),
                )
            : [
                h.div
                  .class(metricClass.plot, metricClass.tone[tone])
                  .attr("aria-hidden", "true")
                  .children(
                    historyPieces(history).flatMap((piece) => [
                      h.div
                        .class(metricClass.area)
                        .style({ clipPath: piece.area })
                        .children(h.div.class(metricClass.shade).style(shade)),
                      h.svg
                        .class(metricClass.line)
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
                  ),
                h.p
                  .class(metricClass.value)
                  .children(
                    value === null
                      ? [
                          h.span.attr("aria-hidden", "true").children("–"),
                          h.span.class("sr-only").children("No data"),
                        ]
                      : formatMetric(value, unit),
                  ),
                before ? h.p.class("sr-only").children(before) : null,
              ],
      );
  },
});
