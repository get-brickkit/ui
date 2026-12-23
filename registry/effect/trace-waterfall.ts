import "@ui-sdk/web/waterfall";
import { visibleWaterfallRows } from "@ui-sdk/core/waterfall";
import { Schema } from "effect";
import { Component, UiSchema } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";
import { ChevronRight, CircleX, Unlink } from "lucide";
import { texture } from "../core/dither";
import { formatLatency, plural, revealHidden } from "../core/format";
import {
  barPlace,
  barText,
  branchesOf,
  CUT_TEXT,
  nestSpans,
  rowsFor,
  SPAN_LABEL,
  timeSpans,
  type SpanKind,
  type SpanNode,
  type SpanTime,
} from "../core/spans";
import { panelHead, SOLID_FAINT } from "../core/styles";
import {
  SPAN_FAILED,
  SPAN_FILL,
  SPANS_AT_ONCE,
  waterfallClass,
} from "../core/waterfall-styles";
import { Button } from "./button";
import { Icon } from "./icon";
import { Notice } from "./notice";
import { nowWhile } from "./now";
import { remember } from "./remember";
import { TraceSpan } from "./request-schema";
import { ArgumentList, TextBlock } from "./text-block";

export const TraceWaterfallProps = Schema.Struct({
  /** The spans of one request, in any order. */
  spans: Schema.Array(TraceSpan),
  /** What the trace is of: `POST /api/orders`. */
  label: Schema.optional(Schema.String),
  /** The span that starts open. */
  defaultSpanId: Schema.optional(Schema.NullOr(Schema.String)),
  /** The time to measure running spans against, in place of the clock. For tests and still pictures. */
  now: Schema.optional(Schema.Number),
  /** Shows a placeholder while the spans load. */
  loading: Schema.optional(Schema.Boolean),
  /** Says why the spans could not be loaded. */
  error: Schema.optional(Schema.NullOr(Schema.String)),
  /** Adds a button to load them again, which sends `RequestedRetry`. */
  canRetry: Schema.optional(Schema.Boolean),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});

export const TraceWaterfallEvents = UiSchema.TaggedEnum({
  /** Somebody wants to load the spans again. */
  RequestedRetry: {},
});

const Detail = <S extends Schema.Top>(value: S) => Schema.Struct({ value });
const UiWaterfall = Html.customElement({
  tag: "ui-waterfall",
  properties: {
    items: Schema.Any,
    range: Schema.Any,
    value: Schema.NullOr(Schema.String),
    expanded: Schema.Array(Schema.String),
    format: Schema.Any,
  },
  events: {
    valuechange: Detail(Schema.NullOr(Schema.String)),
    expandedchange: Detail(Schema.Array(Schema.String)),
    highlight: Schema.Struct({ index: Schema.Number }),
  },
});
const part = <const Tag extends string>(tag: Tag) =>
  Html.customElement({ tag: `ui-waterfall-${tag}` });
const UiHeaderRow = part("header-row");
const UiColumnHeader = part("column-header");
const UiAxis = part("axis");
const UiRow = part("row");
const UiRowHeader = part("row-header");
const UiIndicator = part("indicator");
const UiBar = part("bar");
const UiCell = part("cell");

const TraceWaterfallMessage = UiSchema.TaggedEnum({
  TickedClock: { now: Schema.Number },
  PressedSpan: { id: Schema.String },
  ClosedSpan: {},
  ChangedExpanded: {
    /** Every span that has others below it, and those of them that are open. */
    branches: Schema.Array(Schema.String),
    expanded: Schema.Array(Schema.String),
  },
  NeedsRows: { limit: Schema.Number },
  ClickedRetry: {},
});

const LEGEND: readonly SpanKind[] = ["db", "fetch", "job"];
const waiting = texture(0.36, 8);
// None of this changes with the time, so UI SDK does not index it again.
const treeOf = remember(nestSpans);
const allBranchesOf = remember(branchesOf);
const expandedOf = remember(
  (branches: readonly string[], closed: readonly string[]) =>
    branches.filter((id) => !closed.includes(id)),
);
const visibleOf = remember(visibleWaterfallRows);
const timesOf = remember(timeSpans);
/** The same array while the trace is as long, because a new one is set again. */
const rangeOf = remember((_roots: readonly SpanNode[], duration: number) => [
  0,
  Math.max(duration, 0.001),
]);

const Row = Html.ref("TraceSpan", "ui-waterfall-row");

const TraceWaterfallDef = Html.component({
  name: "TraceWaterfall",
  props: TraceWaterfallProps,
  model: Schema.Struct({
    now: Schema.NullOr(Schema.Number),
    open: Schema.NullOr(Schema.String),
    closed: Schema.Array(Schema.String),
    limit: Schema.Number,
  }),
  message: TraceWaterfallMessage,
  events: TraceWaterfallEvents,
});

const details = TraceWaterfallDef.fragment(
  (h, { span, cut }: SpanNode, { start, duration }: SpanTime) => {
    return h.div
      .key(`${span.id} details`)
      .attr("role", "row")
      .children(
        h.div.attrs({ role: "gridcell", "aria-colspan": "3" }).children(
          h.div.class(waterfallClass.details).children(
            h.div
              .class(waterfallClass.facts)
              .children(
                h.span(SPAN_LABEL[span.kind]),
                h.span(`Starts at +${formatLatency(start)}`),
                h.span(
                  `${span.durationMs === null ? "Still running after" : "Takes"} ${formatLatency(duration)}`,
                ),
                Button(h, { variant: "ghost", size: "text" })
                  .class("ml-auto")
                  .on("click", TraceWaterfallMessage.ClosedSpan())
                  .children("Hide"),
              ),
            cut
              ? h.p
                  .class("text-muted-foreground")
                  .children(
                    `${CUT_TEXT[cut].title}: ${revealHidden(span.parentId ?? "")}`,
                  )
              : null,
            span.error
              ? h.div
                  .class(waterfallClass.error)
                  .children(
                    h.p
                      .class(waterfallClass.errorName)
                      .children(revealHidden(span.error.name ?? "Failed")),
                    h.p
                      .class(waterfallClass.errorText)
                      .children(revealHidden(span.error.message)),
                  )
              : null,
            span.error?.stack
              ? TextBlock(h, {
                  key: `stack ${span.id}`,
                  props: {
                    title: "Stack",
                    tone: "error",
                    text: span.error.stack,
                  },
                })
              : null,
            span.attributes && Object.keys(span.attributes).length > 0
              ? ArgumentList(h, { title: "Attributes", value: span.attributes })
              : null,
          ),
        ),
      );
  },
);

const mark = <M>(
  h: Html.H<M>,
  icon: typeof CircleX,
  colour: string,
  title: string,
  says: string,
) =>
  h.span
    .class(waterfallClass.mark, colour)
    .attr("title", title)
    .children(Icon(h, icon), h.span.class("sr-only").children(says));

const spanRow = TraceWaterfallDef.fragment(
  (
    h,
    node: SpanNode,
    time: SpanTime,
    whole: number,
    index: number,
    open: boolean,
  ) => {
    const { span, cut } = node;
    const running = span.durationMs === null;
    const fill = span.error ? SPAN_FAILED : SPAN_FILL[span.kind];
    return UiRow(h)
      .key(span.id)
      .ref(Row.at(span.id))
      .class(waterfallClass.row)
      .attrs({ value: span.id, "aria-rowindex": String(index + 2) })
      .on("click", TraceWaterfallMessage.PressedSpan({ id: span.id }))
      .on(
        "keydown",
        ({ key }) =>
          key === "Enter" || key === " "
            ? TraceWaterfallMessage.PressedSpan({ id: span.id })
            : key === "Escape" && open
              ? TraceWaterfallMessage.ClosedSpan()
              : undefined,
        { preventDefault: true },
      )
      .children(
        UiRowHeader(h)
          .class(waterfallClass.name)
          .children(
            node.children
              ? UiIndicator(h)
                  .class(waterfallClass.indicator)
                  // It opens the spans below, so the row does not get the press.
                  .on("click", () => undefined)
                  .children(Icon(h, ChevronRight))
              : h.span.class(waterfallClass.leaf).attr("aria-hidden", "true"),
            h.span
              .class(waterfallClass.text)
              .attr("title", revealHidden(span.name))
              .children(revealHidden(span.name) || span.id),
            span.error
              ? mark(h, CircleX, "text-destructive", "Failed", "Failed")
              : null,
            cut
              ? mark(
                  h,
                  Unlink,
                  "text-brick-waiting",
                  CUT_TEXT[cut].title,
                  CUT_TEXT[cut].says,
                )
              : null,
          ),
        UiBar(h)
          .class(waterfallClass.bar)
          .attr("aria-label", barText(node, time))
          .children(
            h.span
              .class(waterfallClass.fill, running && waterfallClass.running)
              .style(barPlace(time, whole))
              .children(
                time.parts.map((each) =>
                  h.i
                    .class(
                      waterfallClass.part,
                      fill,
                      each.waiting && SOLID_FAINT,
                    )
                    .style({
                      insetInlineStart: `${each.from * 100}%`,
                      width: `${(each.to - each.from) * 100}%`,
                      ...(each.waiting ? waiting : {}),
                    }),
                ),
              ),
          ),
        UiCell(h)
          .class(waterfallClass.took)
          .children(
            formatLatency(time.duration),
            running ? h.span.class("sr-only").children(" so far") : null,
          ),
      );
  },
);

const WIDTHS = [
  "ms-0 w-full",
  "ms-[4%] w-11/12",
  "ms-[10%] w-1/4",
  "ms-[40%] w-1/2",
];

const placeholder = <M>(h: Html.H<M>) =>
  h.div
    .class("mt-9.5")
    .attr("role", "status")
    .children(
      h.span.class("sr-only").children("Loading the trace"),
      WIDTHS.map((width) =>
        h.div
          .class("flex h-8 items-center border-t border-border")
          .children(h.span.class(waterfallClass.loading, width)),
      ),
    );

/** One request's spans on one time axis. */
export const TraceWaterfall = TraceWaterfallDef.make({
  init: ($) => ({
    now: null,
    open: $.props.defaultSpanId ?? null,
    closed: [],
    limit: SPANS_AT_ONCE,
  }),
  update: {
    TickedClock: ($, { now }) => $.evolve({ now }),
    // Pressing an open row once more closes it.
    PressedSpan: ($, { id }) =>
      $.evolve({ open: (open) => (open === id ? null : id) }),
    ClosedSpan: ($) => {
      const { open } = $.model;
      if (open === null) return $.model;
      // "Hide" goes away, so the focus goes back to the span.
      return $.evolve({ open: null }).run(
        HtmlCommand.focus(Row.at(open), () => Component.noop, {
          preventScroll: true,
        }),
      );
    },
    ChangedExpanded: ($, { branches, expanded }) =>
      $.evolve({ closed: branches.filter((id) => !expanded.includes(id)) }),
    NeedsRows: ($, { limit }) => $.evolve({ limit }),
    ClickedRetry: ($) => $.emit(TraceWaterfallEvents.RequestedRetry()),
  },
  subscriptions: ({ props }) => [
    nowWhile(
      props.now === undefined &&
        props.spans.some((span) => span.durationMs === null),
      (now) => TraceWaterfallMessage.TickedClock({ now }),
    ),
  ],
  view: (h, model) => {
    const {
      spans,
      label,
      loading = false,
      error,
      canRetry = false,
      className,
    } = h.props;
    const running = spans.some((span) => span.durationMs === null);
    const tree = treeOf(spans);
    const branches = allBranchesOf(tree);
    const expanded = expandedOf(branches, model.closed);
    const rows = visibleOf(tree.roots, expanded);
    const { times, duration } = timesOf(
      tree,
      h.props.now ?? (running ? model.now : null),
    );
    const drawn = rowsFor(tree, model.limit, h.props.defaultSpanId ?? null);
    return h.section
      .class(waterfallClass.root, className)
      .attrs({ "data-brick": "trace-waterfall", "aria-label": "Trace" })
      .children(
        h.header.class(panelHead.root).children(
          h.h2
            .class(panelHead.title)
            .children(
              "Trace ",
              label
                ? h.span
                    .class(waterfallClass.label)
                    .children(revealHidden(label))
                : null,
            ),
          h.div.class(waterfallClass.legend).children(
            LEGEND.map((kind) =>
              h.span
                .class(waterfallClass.legendItem)
                .children(
                  h.i
                    .class(waterfallClass.swatch, SPAN_FILL[kind])
                    .attr("aria-hidden", "true"),
                  SPAN_LABEL[kind],
                ),
            ),
            h.span
              .class(waterfallClass.legendItem)
              .children(
                h.i
                  .class(waterfallClass.swatchWaiting)
                  .attr("aria-hidden", "true")
                  .style(waiting),
                "Waiting",
              ),
          ),
        ),
        error
          ? Notice(h, {
              alert: true,
              title: "Could not load the trace",
              text: error,
              action: canRetry
                ? [
                    Button(h)
                      .on("click", TraceWaterfallMessage.ClickedRetry())
                      .children("Try again"),
                  ]
                : [],
            })
          : loading
            ? placeholder(h)
            : rows.length === 0
              ? Notice(h, {
                  title: "No spans",
                  text: "Nothing was recorded for this request.",
                })
              : [
                  UiWaterfall(h)
                    .class(waterfallClass.tree)
                    .attrs({
                      "aria-label": "Spans",
                      "aria-rowcount": String(rows.length + 1),
                    })
                    .props({
                      items: tree.roots,
                      range: rangeOf(tree.roots, duration),
                      value: model.open,
                      expanded,
                      format: formatLatency,
                    })
                    // The rows say themselves when they are pressed.
                    .on("valuechange", () => undefined, {
                      preventDefault: "always",
                    })
                    .on(
                      "expandedchange",
                      ({ value }) =>
                        TraceWaterfallMessage.ChangedExpanded({
                          branches,
                          expanded: value,
                        }),
                      { preventDefault: "always" },
                    )
                    .on("highlight", ({ index }) =>
                      index < drawn
                        ? undefined
                        : TraceWaterfallMessage.NeedsRows({
                            limit: index + SPANS_AT_ONCE,
                          }),
                    )
                    .children(
                      UiHeaderRow(h)
                        .class(waterfallClass.head)
                        .children(
                          UiColumnHeader(h)
                            .class(waterfallClass.headName)
                            .children("Span"),
                          UiColumnHeader(h)
                            .class(waterfallClass.headTime)
                            .children(
                              h.span.class("sr-only").children("Timeline"),
                              UiAxis(h)
                                .class(
                                  waterfallClass.axis,
                                  waterfallClass.ticks,
                                )
                                .attr("max-ticks", "6"),
                            ),
                          UiColumnHeader(h)
                            .class("sr-only")
                            .children("Duration"),
                        ),
                      rows.slice(0, drawn).flatMap(({ item, index }) => {
                        const node = item as SpanNode;
                        const time = times.get(item.value)!;
                        const open = model.open === item.value;
                        return [
                          spanRow(h, node, time, duration, index, open),
                          open ? details(h, node, time) : null,
                        ];
                      }),
                    ),
                  rows.length > drawn
                    ? h.div
                        .class("flex justify-center border-t border-border p-2")
                        .children(
                          Button(h)
                            .on(
                              "click",
                              TraceWaterfallMessage.NeedsRows({
                                limit: drawn + SPANS_AT_ONCE,
                              }),
                            )
                            .children(
                              `Show more of the ${plural(rows.length - drawn, "span")} left`,
                            ),
                        )
                    : null,
                ],
      );
  },
});
