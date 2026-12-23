import { Schema } from "effect";
import { Component, UiSchema } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";
import { ChevronDown, ChevronRight } from "lucide";
import {
  bodyRows,
  formatBytes,
  readBody,
  responseSize,
  ROWS_AT_ONCE,
  statusTone,
  statusWords,
  TIMING,
  type ApiResponse as Response,
  type BodyRow,
} from "../core/api-response";
import { barClass, markedClass, TOKEN } from "../core/api-styles";
import { texture, threshold } from "../core/dither";
import { formatCount, formatLatency, revealHidden } from "../core/format";
import { PART, responseClass } from "../core/response-viewer-styles";
import { TONE_TEXT } from "../core/styles";
import { runWave } from "../core/wave";
import { ApiResponse } from "./api-schema";
import { attach } from "./attach";
import { Button } from "./button";
import { Icon } from "./icon";
import { Notice } from "./notice";
import { remember } from "./remember";
import { CopyButton, TextBlock } from "./text-block";

export const ResponseViewerProps = Schema.Struct({
  /** What came back, or null when nothing did yet. */
  response: Schema.NullOr(ApiResponse),
  /** A request is on its way. */
  pending: Schema.optional(Schema.Boolean),
  /** Says why there is no answer, when the server could not be reached. */
  error: Schema.optional(Schema.NullOr(Schema.String)),
  /** Adds a button to send the request again when there was no answer, which sends `RequestedRetry`. */
  canRetry: Schema.optional(Schema.Boolean),
  /** The field that is marked here, in the form and in the code, such as `items.sku`. */
  marked: Schema.optional(Schema.NullOr(Schema.String)),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});

export const ResponseViewerEvents = UiSchema.TaggedEnum({
  /** Somebody wants to send the request again. */
  RequestedRetry: {},
  /** Somebody points at a field, or leaves it, which is null. */
  RequestedMark: { field: Schema.NullOr(Schema.String) },
});

const ResponseViewerMessage = UiSchema.TaggedEnum({
  ClickedRetry: {},
  MarkedField: { field: Schema.NullOr(Schema.String) },
  ClickedFold: { key: Schema.String },
  ClickedMore: {},
  ChangedResponse: {},
});

const WAITED = texture(0.5);
const RunWave = attach("RunWave", (canvas) =>
  runWave(canvas as HTMLCanvasElement, (column, row) =>
    threshold(8, column, row),
  ),
);
const bodyOf = remember(readBody);

const ResponseViewerDef = Html.component({
  name: "ResponseViewer",
  props: ResponseViewerProps,
  model: Schema.Struct({
    folded: Schema.Array(Schema.String),
    limit: Schema.Number,
  }),
  message: ResponseViewerMessage,
  events: ResponseViewerEvents,
  /** More controls, at the right of the title. */
  slots: ["actions"],
});
const Title = Html.ref("ResponseViewerTitle", "h2");
const BodyBox = Html.ref("ResponseViewerBody", "div");

const START = { folded: [], limit: ROWS_AT_ONCE };

const line = ResponseViewerDef.fragment((h, row: BodyRow) => {
  const { depth, name, inList, open, kind } = row;
  const { marked = null } = h.props;
  const mark = (field: string | null) =>
    ResponseViewerMessage.MarkedField({ field });
  const word = h.span
    .key("name")
    .class(markedClass, inList ? responseClass.holds : TOKEN.name)
    .attr(
      "data-marked",
      row.mark !== null && !inList && row.mark === marked ? "true" : undefined,
    );
  const label =
    name === null
      ? null
      : [
          (inList
            ? word
            : word
                .on("pointerenter", mark(row.mark))
                .on("pointerleave", mark(null))
          ).children(revealHidden(name)),
          ": ",
        ];
  const value = h.span
    .key("value")
    .class(
      kind === "holds" ? responseClass.holds : TOKEN[kind],
      kind !== "holds" && responseClass.long,
    )
    .children(revealHidden(row.text));
  return h.div
    .key(row.key)
    .class(responseClass.row)
    .children(
      h.span
        .key("inside")
        .attr("aria-hidden", "true")
        .style(responseClass.inside(depth)),
      open === null
        ? h.span
            .key("leaf")
            .class(responseClass.leaf)
            .children(
              label,
              value,
              row.hidden > 0
                ? h.span
                    .key("hidden")
                    .class(responseClass.holds)
                    .children(` ${formatCount(row.hidden)} more characters`)
                : null,
            )
        : h.button
            .class(responseClass.fold)
            .attrs({ type: "button", "aria-expanded": `${open}` })
            .on("click", ResponseViewerMessage.ClickedFold({ key: row.key }))
            .children(
              Icon(h, open ? ChevronDown : ChevronRight),
              h.span.children(label, value),
            ),
    );
});

const body = ResponseViewerDef.fragment(
  (h, response: Response, folded: readonly string[], limit: number) => {
    const read = bodyOf(response);
    if (read.kind === "empty") {
      return h.div
        .key("body")
        .class(responseClass.empty, "border-t border-border")
        .children(h.p("This answer has no body."));
    }
    if (read.kind === "text") {
      return h.div
        .key("body")
        .class(responseClass.body)
        .children(
          TextBlock(h, {
            props: { title: "Body", text: read.text, bare: true },
          }),
        );
    }
    const { rows, more } = bodyRows(read.value, folded, limit);
    return h.div
      .ref(BodyBox)
      .key("body")
      .class(responseClass.body)
      .attrs({
        // A box that scrolls has to be reachable with the keyboard.
        tabindex: "0",
        role: "group",
        "aria-label": "Body",
      })
      .children(
        h.div
          .class(responseClass.rows)
          .children(rows.map((row) => line(h, row))),
        more
          ? h.button
              .class(responseClass.more)
              .attr("type", "button")
              .on("click", ResponseViewerMessage.ClickedMore())
              .children("Show more")
          : null,
      );
  },
);

const answer = <M>(h: Html.H<M>, response: Response) => {
  const { status, headers = [], timing, durationMs } = response;
  return [
    h.div
      .key("summary")
      .class(responseClass.summary)
      .children(
        h.strong
          .class(responseClass.status, TONE_TEXT[statusTone(status)])
          .children(String(status)),
        h.span
          .key("words")
          .class("text-muted-foreground")
          .children(statusWords(status)),
        h.span
          .key("facts")
          .class(responseClass.facts)
          .children(
            h.span.key("time").children(formatLatency(durationMs)),
            h.span.key("size").children(formatBytes(responseSize(response))),
          ),
      ),
    timing
      ? h.div
          .key("time")
          .class(responseClass.time)
          .children(
            h.div
              .class(responseClass.bar)
              .attr("aria-hidden", "true")
              .children(
                TIMING.map(([part]) =>
                  h.i
                    .key(part)
                    .class(responseClass.part, PART[part])
                    .style({
                      flex: String(Math.max(0, timing[part])),
                      ...(part === "wait" ? WAITED : {}),
                    }),
                ),
              ),
            h.ul.class(responseClass.legend).children(
              TIMING.map(([part, name]) =>
                h.li.key(part).children(
                  h.i
                    .class(responseClass.sign, PART[part])
                    .attr("aria-hidden", "true")
                    .style(part === "wait" ? WAITED : {}),
                  `${name} ${formatLatency(timing[part])}`,
                ),
              ),
            ),
          )
      : null,
    headers.length > 0
      ? h.details.class(responseClass.headers).children(
          h.summary
            .class(responseClass.headersTitle)
            .children(`Headers ${formatCount(headers.length)}`),
          h.dl(
            headers.map(([name, value], index) =>
              h.div
                .key(String(index))
                .class(responseClass.header)
                .children(
                  h.dt
                    .class(responseClass.headerName)
                    .children(revealHidden(name)),
                  h.dd
                    .class(responseClass.headerValue)
                    .children(revealHidden(value)),
                ),
            ),
          ),
        )
      : null,
  ];
};

/** The answer of a server: its status, how long it took and what it says. */
export const ResponseViewer = ResponseViewerDef.make({
  init: () => START,
  // Another answer opens as if it was the first.
  onPropsChange: (props, before) =>
    props.response === before.response
      ? undefined
      : ResponseViewerMessage.ChangedResponse(),
  update: {
    ClickedRetry: ($) =>
      $.emit(ResponseViewerEvents.RequestedRetry()).run(
        // The button goes away, and the focus would go with it.
        HtmlCommand.focus(Title, () => Component.noop, { preventScroll: true }),
      ),
    MarkedField: ($, { field }) =>
      $.emit(ResponseViewerEvents.RequestedMark({ field })),
    ClickedFold: ($, { key }) =>
      $.evolve({
        folded: (folded) =>
          folded.includes(key)
            ? folded.filter((each) => each !== key)
            : [...folded, key],
      }),
    ClickedMore: ($) => {
      const limit = $.model.limit + ROWS_AT_ONCE * 5;
      const { response } = $.props;
      const read = response && bodyOf(response);
      const next = $.evolve({ limit });
      return read?.kind === "json" &&
        !bodyRows(read.value, $.model.folded, limit).more
        ? // With the last rows the button goes away, and the focus with it.
          next.run(
            HtmlCommand.focus(BodyBox, () => Component.noop, {
              preventScroll: true,
            }),
          )
        : next;
    },
    ChangedResponse: ($) => $.evolve(START),
  },
  view: (h, { folded, limit }) => {
    const {
      response,
      pending = false,
      error,
      canRetry = false,
      className,
    } = h.props;
    const shown = pending || error ? null : response;
    return h.section
      .class(responseClass.root, className)
      .attrs({ "data-brick": "response-viewer", "aria-label": "Response" })
      .children(
        h.header.class(barClass).children(
          h.h2
            .ref(Title)
            .class(responseClass.title)
            .attr("tabindex", "-1")
            .children("Response"),
          shown?.body
            ? CopyButton(h, {
                props: { text: shown.body, label: "Copy the body", word: true },
              })
            : null,
          h.slots.actions,
        ),
        h.span
          .class("sr-only")
          .attr("role", "status")
          .children(
            shown
              ? `${shown.status} ${statusWords(shown.status)}, ${formatLatency(shown.durationMs)}`
              : pending
                ? "Waiting for the server"
                : "",
          ),
        shown
          ? [...answer(h, shown), body(h, shown, folded, limit)]
          : h.div
              .key("empty")
              .class(responseClass.empty)
              .children(
                pending
                  ? [
                      h.canvas
                        .class(responseClass.wave)
                        .attr("aria-hidden", "true")
                        .onMount(RunWave()),
                      h.p
                        .class(responseClass.says)
                        .children("Waiting for the server"),
                    ]
                  : error
                    ? Notice(h, {
                        alert: true,
                        title: "Could not reach the server",
                        text: error,
                        action: canRetry
                          ? [
                              Button(h)
                                .on(
                                  "click",
                                  ResponseViewerMessage.ClickedRetry(),
                                )
                                .children("Send again"),
                            ]
                          : [],
                      })
                    : h.p
                        .class(responseClass.says)
                        .children("Send the request to see the answer"),
              ),
      );
  },
});
