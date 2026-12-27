import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { CALM_AREA } from "../core/chart-styles";
import { revealHidden } from "../core/format";
import {
  ASKED,
  DENSE_BARS,
  historyBars,
  historyText,
  nameParts,
  oldestText,
  QUEUES_AT_ONCE,
  queueText,
  shortCount,
  walkMore,
  type JobQueue as Queue,
} from "../core/jobs";
import { queueClass } from "../core/queue-overview-styles";
import { attach } from "./attach";
import { Button } from "./button";
import { JobQueue } from "./job-schema";
import { Notice } from "./notice";
import { nowWhile } from "./now";
import { calmTexture } from "./textures";

export const QueueOverviewProps = Schema.Struct({
  /** The queues, in your order. */
  queues: Schema.Array(JobQueue),
  /** What the bars show: `Waiting, the last 5 minutes`. */
  historyLabel: Schema.optional(Schema.String),
  /** The name of the queue whose jobs are shown elsewhere. */
  chosen: Schema.optional(Schema.NullOr(Schema.String)),
  /** Lets somebody choose a queue, which sends `RequestedQueue`. Without it a name is only text. */
  canChoose: Schema.optional(Schema.Boolean),
  /** Lets somebody pause a queue, which sends `RequestedPause`. Without it there is no button. */
  canPause: Schema.optional(Schema.Boolean),
  /** The names of the queues that somebody asked to pause or to go on, until your server has answered. */
  asked: Schema.optional(Schema.Array(Schema.String)),
  /** Nobody can press the buttons, such as while there is no connection. */
  disabled: Schema.optional(Schema.Boolean),
  /** Names the list for a screen reader. */
  label: Schema.optional(Schema.String),
  /** Shows a placeholder while the queues load. */
  loading: Schema.optional(Schema.Boolean),
  /** Says why the queues could not be loaded. */
  error: Schema.optional(Schema.NullOr(Schema.String)),
  /** Adds a button to load them again, which sends `RequestedRetry`. */
  canRetry: Schema.optional(Schema.Boolean),
  /** The time to measure against, in place of the clock. For tests and still pictures. */
  now: Schema.optional(Schema.Number),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});

export const QueueOverviewEvents = UiSchema.TaggedEnum({
  /** Somebody chose a queue. Null when they took it back. */
  RequestedQueue: { name: Schema.NullOr(Schema.String) },
  /** Somebody wants to pause a queue, or to let it go on. */
  RequestedPause: { name: Schema.String, paused: Schema.Boolean },
  /** Somebody wants to load the queues again. */
  RequestedRetry: {},
});

const QueueOverviewMessage = UiSchema.TaggedEnum({
  TickedClock: { now: Schema.Number },
  ClickedQueue: { name: Schema.String },
  ClickedPause: { name: Schema.String, paused: Schema.Boolean },
  ClickedMore: {},
  ClickedRetry: {},
});

const QueueOverviewDef = Html.component({
  name: "QueueOverview",
  props: QueueOverviewProps,
  model: Schema.Struct({
    now: Schema.NullOr(Schema.Number),
    limit: Schema.Number,
  }),
  message: QueueOverviewMessage,
  events: QueueOverviewEvents,
  restore: false,
});

const FollowMore = attach("FollowMoreQueues", (node) =>
  walkMore(node, QUEUES_AT_ONCE),
);

const historyOf = <M>(h: Html.H<M>, queue: Queue) =>
  h.div
    .key("history")
    .class(queueClass.history)
    .attrs({
      role: "img",
      "aria-label": historyText(queue),
      "data-dense": queue.history.length > DENSE_BARS ? "true" : undefined,
    })
    .style(calmTexture)
    .children(
      historyBars(queue.history).map((height, index) =>
        h.i
          .key(String(index))
          .class(queueClass.bar, CALM_AREA)
          .style({ height: `${height}%` }),
      ),
    );

const nameOf = <M>(h: Html.H<M>, name: string) => {
  const [start, end] = nameParts(name);
  return h.span
    .class(queueClass.parts)
    .children(
      h.span.key("start").class(queueClass.start).children(start),
      end ? h.span.key("end").class(queueClass.end).children(end) : null,
    );
};

const row = QueueOverviewDef.fragment((h, queue: Queue, now: number | null) => {
  const {
    chosen = null,
    canChoose = false,
    canPause = false,
    asked = [],
    disabled = false,
  } = h.props;
  const { waiting, running, size, failed, paused } = queue;
  const name = revealHidden(queue.name);
  const { text, late } = queueText(queue, now);
  const isChosen = queue.name === chosen;
  const isAsked = asked.includes(queue.name);
  const label = (word: string) =>
    h.span.key("label").class(queueClass.label).children(` ${word}`);
  return h.li
    .key(queue.name)
    .class(queueClass.row, isChosen && queueClass.chosen)
    .attr("data-chosen", isChosen ? "true" : undefined)
    .children(
      h.div
        .key("names")
        .class(queueClass.names)
        .children(
          h.h3
            .key("name")
            .attr("tabindex", "-1")
            .class(queueClass.name)
            .children(
              canChoose
                ? h.button
                    .class(queueClass.choose)
                    .attrs({
                      type: "button",
                      "aria-pressed": `${isChosen}`,
                      "aria-label": name,
                      title: name,
                    })
                    .on(
                      "click",
                      QueueOverviewMessage.ClickedQueue({ name: queue.name }),
                    )
                    .children(nameOf(h, name))
                : nameOf(h, name),
            ),
          h.p
            .key("says")
            .class(queueClass.says, late ? queueClass.late : queueClass.none)
            .attr("title", text)
            .children(text),
        ),
      h.lazy(historyOf, queue),
      h.p
        .key("oldest")
        .class(
          queueClass.number,
          queue.oldestAt === null
            ? queueClass.none
            : late && !paused && queueClass.late,
        )
        .children(oldestText(queue, now), label("Oldest")),
      h.p
        .key("waiting")
        .class(queueClass.number)
        .children(shortCount(waiting), label("Waiting")),
      h.p
        .key("running")
        .class(queueClass.number)
        .children(
          shortCount(running),
          size === undefined
            ? null
            : h.span
                .key("size")
                .class(queueClass.none)
                .children(` of ${shortCount(size)}`),
          label("Running"),
        ),
      h.p
        .key("failed")
        .class(
          queueClass.number,
          failed > 0 ? queueClass.failed : queueClass.none,
        )
        .children(shortCount(failed), label("Failed")),
      canPause
        ? h.div
            .key("action")
            .class(queueClass.action)
            .children(
              Button(h)
                .attr("aria-disabled", disabled || isAsked ? "true" : undefined)
                .on(
                  "click",
                  QueueOverviewMessage.ClickedPause({
                    name: queue.name,
                    paused: !paused,
                  }),
                )
                .children(
                  isAsked ? ASKED : paused ? "Go on" : "Pause",
                  h.span.class("sr-only").children(` ${name}`),
                ),
            )
        : null,
    );
});

const placeholder = <M>(h: Html.H<M>) =>
  h.div
    .key("loading")
    .attr("role", "status")
    .children(
      h.span.class("sr-only").children("Loading the queues"),
      Array.from({ length: 4 }, (_, index) =>
        h.div
          .key(String(index))
          .class(queueClass.waiting)
          .children(
            h.span.key("name").class(queueClass.loadingName),
            h.span.key("history").class(queueClass.loading),
          ),
      ),
    );

/** How far behind each queue is, with what waited over the last minutes. */
export const QueueOverview = QueueOverviewDef.make({
  init: () => ({ now: null, limit: QUEUES_AT_ONCE }),
  update: {
    TickedClock: ($, { now }) => $.evolve({ now }),
    ClickedQueue: ($, { name }) =>
      $.emit(
        QueueOverviewEvents.RequestedQueue({
          name: $.props.chosen === name ? null : name,
        }),
      ),
    ClickedPause: ($, event) =>
      $.props.disabled || $.props.asked?.includes(event.name)
        ? $.model
        : $.emit(QueueOverviewEvents.RequestedPause(event)),
    ClickedMore: ($) => $.evolve({ limit: (limit) => limit + QUEUES_AT_ONCE }),
    ClickedRetry: ($) => $.emit(QueueOverviewEvents.RequestedRetry()),
  },
  subscriptions: ({ props }) => [
    props.now === undefined &&
      nowWhile(true, (now) => QueueOverviewMessage.TickedClock({ now })),
  ],
  view: (h, model) => {
    const {
      queues,
      historyLabel = "Waiting over time",
      label = "Queues",
      loading = false,
      error,
      canRetry = false,
      className,
    } = h.props;
    const now = h.props.now ?? model.now;
    const right = (word: string) =>
      h.span.key(word).class(queueClass.right).children(word);
    return h.section
      .class(queueClass.root, className)
      .attrs({ "data-brick": "queue-overview", "aria-label": label })
      .onMount(FollowMore())
      .children(
        error
          ? Notice(h, {
              alert: true,
              title: "Could not load the queues",
              text: error,
              action: canRetry
                ? [
                    Button(h)
                      .on("click", QueueOverviewMessage.ClickedRetry())
                      .children("Try again"),
                  ]
                : [],
            })
          : loading
            ? placeholder(h)
            : queues.length === 0
              ? Notice(h, {
                  title: "No queues yet",
                  text: "Once a queue has jobs, it shows up here.",
                })
              : [
                  h.div
                    .key("head")
                    .class(queueClass.head)
                    .attr("aria-hidden", "true")
                    .children(
                      h.span.key("Queue").children("Queue"),
                      h.span.key("history").children(historyLabel),
                      right("Oldest"),
                      right("Waiting"),
                      right("Running"),
                      right("Failed"),
                    ),
                  h.ul
                    .key("queues")
                    .children(
                      queues
                        .slice(0, model.limit)
                        .map((queue) => row(h, queue, now)),
                    ),
                  queues.length > model.limit
                    ? h.div
                        .key("more")
                        .class(queueClass.more)
                        .children(
                          Button(h, { variant: "ghost" })
                            .attr("data-more", "")
                            .on("click", QueueOverviewMessage.ClickedMore())
                            .children(
                              `Show more of the ${shortCount(queues.length - model.limit)} left`,
                            ),
                        )
                    : null,
                ],
      );
  },
});
