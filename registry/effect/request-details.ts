import { Schema } from "effect";
import { UiSchema, type View } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  detailsClass,
  LEVEL_TEXT,
  LINES_AT_ONCE,
} from "../core/details-styles";
import {
  formatDate,
  formatElapsed,
  formatLatency,
  keysOf,
  plural,
  revealHidden,
} from "../core/format";
import {
  OUTCOME_LABEL,
  OUTCOME_TONE,
  outcomeOf,
  requestReport,
  statusText,
} from "../core/requests";
import { panelHead, TONE_TEXT } from "../core/styles";
import { Button } from "./button";
import { Notice } from "./notice";
import { nowWhile } from "./now";
import { ApiRequest, RequestLogLine } from "./request-schema";
import { CopyButton, TextBlock } from "./text-block";

export const RequestDetailsProps = Schema.Struct({
  /** The request, or null while none is chosen. */
  request: Schema.NullOr(ApiRequest),
  /** What it logged, oldest first. */
  logs: Schema.optional(Schema.Array(RequestLogLine)),
  /** The logs are still on their way. What `request` says shows already. */
  loading: Schema.optional(Schema.Boolean),
  /** The logs of this request have been deleted. */
  gone: Schema.optional(Schema.Boolean),
  /** Says why the logs could not be loaded. */
  error: Schema.optional(Schema.NullOr(Schema.String)),
  /** Adds a button to load them again, which sends `RequestedRetry`. */
  canRetry: Schema.optional(Schema.Boolean),
  /** The time to measure a running request against, in place of the clock. For tests and still pictures. */
  now: Schema.optional(Schema.Number),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});

export const RequestDetailsEvents = UiSchema.TaggedEnum({
  /** Somebody wants to load the logs again. */
  RequestedRetry: {},
});

const RequestDetailsMessage = UiSchema.TaggedEnum({
  TickedClock: { now: Schema.Number },
  ChangedRequest: {},
  ClickedMore: {},
  ClickedRetry: {},
});

const fact = <M, C extends View.Children<M>>(
  h: Html.H<M>,
  name: string,
  children: C,
) =>
  h.div
    .key(name)
    .class(detailsClass.fact)
    .children(
      h.dt.class(detailsClass.name).children(name),
      h.dd.class(detailsClass.value).children(children),
    );

const WIDTHS = ["w-2/3", "w-5/6", "w-1/2", "w-3/4"];

const placeholder = <M>(h: Html.H<M>, label: string, rows: number) =>
  h.div.attr("role", "status").children(
    h.span.class("sr-only").children(label),
    Array.from({ length: rows }, (_, index) =>
      h.div
        .class("flex h-8 items-center")
        .children(
          h.span.class(detailsClass.loading, WIDTHS[index % WIDTHS.length]),
        ),
    ),
  );

/** One request: the facts, what went wrong and what it logged. */
export const RequestDetails = Html.component({
  name: "RequestDetails",
  props: RequestDetailsProps,
  model: Schema.Struct({
    now: Schema.NullOr(Schema.Number),
    limit: Schema.Number,
  }),
  message: RequestDetailsMessage,
  events: RequestDetailsEvents,
}).make({
  init: () => ({ now: null, limit: LINES_AT_ONCE }),
  onPropsChange: (props, before) =>
    props.request?.id === before.request?.id
      ? undefined
      : RequestDetailsMessage.ChangedRequest(),
  update: {
    TickedClock: ($, { now }) => $.evolve({ now }),
    ChangedRequest: ($) => $.evolve({ limit: LINES_AT_ONCE }),
    ClickedMore: ($) =>
      $.evolve({ limit: (limit) => limit + LINES_AT_ONCE * 5 }),
    ClickedRetry: ($) => $.emit(RequestDetailsEvents.RequestedRetry()),
  },
  subscriptions: ({ props }) => [
    nowWhile(
      props.now === undefined && props.request?.durationMs === null,
      (now) => RequestDetailsMessage.TickedClock({ now }),
    ),
  ],
  view: (h, model) => {
    const {
      request,
      logs = [],
      loading = false,
      gone = false,
      error,
      canRetry = false,
      className,
    } = h.props;
    const now = h.props.now ?? model.now;
    const retry = canRetry
      ? Button(h)
          .on("click", RequestDetailsMessage.ClickedRetry())
          .children("Try again")
      : null;
    const root = h.section.class(detailsClass.root, className).attrs({
      "data-brick": "request-details",
      "aria-label": "Request details",
    });
    const title = h.h2.class(panelHead.title).children("Request details");
    if (!request) {
      return root.children(
        h.header.class(panelHead.root).children(title),
        error
          ? Notice(h, {
              alert: true,
              title: "Could not load the request",
              text: error,
              action: [retry],
            })
          : loading
            ? placeholder(h, "Loading the request", 6)
            : gone
              ? Notice(h, {
                  title: "This request is no longer kept",
                  text: "It was deleted to make room for newer ones.",
                })
              : Notice(h, {
                  title: "No request chosen",
                  text: "Choose one to see its facts, its error and its logs.",
                }),
      );
    }

    const outcome = outcomeOf(request);
    const failed = outcome === "client" || outcome === "server";
    const lines = logs.slice(0, model.limit);
    const keys = keysOf(lines.map((line) => line.id));
    return root.children(
      h.header.class(panelHead.root).children(
        title,
        h.span
          .class(detailsClass.status, TONE_TEXT[OUTCOME_TONE[outcome]])
          .children(statusText(request)),
        h.span.class("-mx-1.5").children(
          CopyButton(h, {
            key: `request ${request.id}`,
            props: {
              text: requestReport(request, logs),
              label: "Copy the request",
            },
          }),
        ),
      ),
      h.dl.class(detailsClass.facts).children(
        fact(h, "Request", [
          revealHidden(`${request.method} ${request.route}`),
        ]),
        fact(h, "Started", [
          model.now === null ? "" : formatDate(request.startedAt),
        ]),
        request.handler
          ? fact(h, "Handled by", [revealHidden(request.handler)])
          : null,
        fact(h, "Took", [
          request.durationMs !== null
            ? formatLatency(request.durationMs)
            : now === null
              ? "Still running"
              : `${formatElapsed(now - request.startedAt)} so far`,
        ]),
        request.traceId
          ? fact(h, "Trace", [
              revealHidden(request.traceId),
              h.span.class(detailsClass.copy).children(
                CopyButton(h, {
                  key: `trace ${request.id}`,
                  props: { text: request.traceId, label: "Copy the trace id" },
                }),
              ),
            ])
          : null,
      ),
      failed
        ? h.div
            .class(detailsClass.error)
            .children(
              h.p
                .class(detailsClass.errorTitle)
                .children(
                  request.error?.name
                    ? `${OUTCOME_LABEL[outcome]}: ${revealHidden(request.error.name)}`
                    : OUTCOME_LABEL[outcome],
                ),
              h.p
                .class(detailsClass.errorText)
                .children(
                  request.error
                    ? revealHidden(request.error.message)
                    : request.status === null
                      ? "The connection closed before there was an answer."
                      : "No message was recorded.",
                ),
            )
        : null,
      request.error?.stack
        ? h.details
            .key(`stack ${request.id}`)
            .class(detailsClass.stack)
            .children(
              h.summary.class(detailsClass.stackTitle).children("Stack trace"),
              TextBlock(h, {
                key: `stack ${request.id}`,
                props: {
                  title: "Stack",
                  tone: "error",
                  text: request.error.stack,
                },
              }),
            )
        : null,
      h.h3
        .class(detailsClass.logs)
        .children(
          logs.length > LINES_AT_ONCE
            ? plural(logs.length, "log line")
            : "Logs",
        ),
      logs.length > 0
        ? h.div.attrs({ role: "list", "aria-label": "Logs" }).children(
            lines.map((line, index) =>
              h.div
                .key(keys[index]!)
                .class(detailsClass.line)
                .attr("role", "listitem")
                .children(
                  h.span
                    .class(detailsClass.time)
                    .children(`+${formatLatency(line.at - request.startedAt)}`),
                  h.span.class(LEVEL_TEXT[line.level]).children(line.level),
                  h.span
                    .class(detailsClass.message)
                    .children(revealHidden(line.message)),
                ),
            ),
          )
        : null,
      logs.length > model.limit
        ? Button(h)
            .class("mt-2")
            .on("click", RequestDetailsMessage.ClickedMore())
            .children(
              `Show more of the ${plural(logs.length - model.limit, "line")} left`,
            )
        : null,
      error
        ? h.div.class("flex flex-wrap items-center gap-2 text-xs").children(
            h.p
              .class(detailsClass.failed)
              .attr("role", "alert")
              .children(`Could not load the logs: ${revealHidden(error)}`),
            retry,
          )
        : loading
          ? placeholder(h, "Loading the logs", 3)
          : gone
            ? h.p
                .class(detailsClass.hint)
                .children("The logs are no longer kept.")
            : logs.length === 0
              ? h.p
                  .class(detailsClass.hint)
                  .children(
                    request.durationMs === null
                      ? "Nothing logged so far."
                      : "It logged nothing.",
                  )
              : null,
    );
  },
});
