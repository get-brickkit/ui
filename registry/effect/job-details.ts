import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { texture } from "../core/dither";
import { plural } from "../core/format";
import { jobClass, TRY_FILL, TRY_LEVEL } from "../core/job-details-styles";
import {
  ACTION_LABEL,
  actionsOf,
  ASKED,
  jobFacts,
  jobHeading,
  TRIES_AT_ONCE,
  tryRows,
  walkMore,
  type TryRow,
} from "../core/jobs";
import { attach } from "./attach";
import { Button } from "./button";
import { Job, JobAction } from "./job-schema";
import { Notice } from "./notice";
import { nowWhile } from "./now";

export const JobDetailsProps = Schema.Struct({
  /** The job. Null while it loads. */
  job: Schema.NullOr(Job),
  /** How many jobs of its queue come first, for one that waits. */
  ahead: Schema.optional(Schema.NullOr(Schema.Number)),
  /** Lets somebody stop the job, try it now or run it again, which sends `RequestedAction`. Without it there are no buttons. */
  canAct: Schema.optional(Schema.Boolean),
  /** What somebody asked for, until your server has answered. */
  asked: Schema.optional(Schema.NullOr(JobAction)),
  /** Nobody can press the buttons, such as while there is no connection. */
  disabled: Schema.optional(Schema.Boolean),
  /** Says why the job could not be loaded. */
  error: Schema.optional(Schema.NullOr(Schema.String)),
  /** Adds a button to load it again, which sends `RequestedRetry`. */
  canRetry: Schema.optional(Schema.Boolean),
  /** The time to measure against, in place of the clock. For tests and still pictures. */
  now: Schema.optional(Schema.Number),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});

export const JobDetailsEvents = UiSchema.TaggedEnum({
  /** Somebody wants to stop the job, to try it now or to run it again. */
  RequestedAction: { action: JobAction },
  /** Somebody wants to load the job again. */
  RequestedRetry: {},
});

const JobDetailsMessage = UiSchema.TaggedEnum({
  TickedClock: { now: Schema.Number },
  ClickedAction: { action: JobAction },
  ClickedEarlier: {},
  ClickedRetry: {},
});

const FollowEarlier = attach("FollowEarlierTries", (node) =>
  walkMore(node, TRIES_AT_ONCE, "ol"),
);

const textureOf = (level: number | null) =>
  level === null ? {} : texture(level, 8);
const TEXTURE: Record<TryRow["kind"], ReturnType<typeof textureOf>> = {
  work: textureOf(TRY_LEVEL.work),
  waiting: textureOf(TRY_LEVEL.waiting),
  failed: textureOf(TRY_LEVEL.failed),
};

const tryRow = <M>(h: Html.H<M>, row: TryRow) =>
  h.li
    .key(row.key)
    .class(jobClass.row)
    .children(
      h.span.key("label").class(jobClass.label).children(row.label),
      h.span
        .key("words")
        .children(
          `${row.title} `,
          h.span.key("note").class(jobClass.note).children(row.note),
        ),
      h.span
        .key("line")
        .class(jobClass.line)
        .attr("aria-hidden", "true")
        .children(
          h.i.class(jobClass.fill, TRY_FILL[row.kind]).style({
            left: `${row.start}%`,
            width: `${row.size}%`,
            ...TEXTURE[row.kind],
          }),
        ),
      h.span.key("took").class(jobClass.took).children(row.took),
    );

/** One job with its tries and the time between them, on one line of time. */
export const JobDetails = Html.component({
  name: "JobDetails",
  props: JobDetailsProps,
  model: Schema.Struct({
    now: Schema.NullOr(Schema.Number),
    /** Set from the first tick on, also when `now` is a prop. */
    inBrowser: Schema.Boolean,
    limit: Schema.Number,
  }),
  message: JobDetailsMessage,
  events: JobDetailsEvents,
  restore: false,
}).make({
  init: () => ({ now: null, inBrowser: false, limit: TRIES_AT_ONCE }),
  update: {
    TickedClock: ($, { now }) => $.evolve({ now, inBrowser: true }),
    ClickedAction: ($, { action }) =>
      $.props.disabled || $.props.asked
        ? $.model
        : $.emit(JobDetailsEvents.RequestedAction({ action })),
    ClickedEarlier: ($) =>
      $.evolve({ limit: (limit) => limit + TRIES_AT_ONCE }),
    ClickedRetry: ($) => $.emit(JobDetailsEvents.RequestedRetry()),
  },
  subscriptions: ({ props }) => [
    nowWhile(props.now === undefined, (now) =>
      JobDetailsMessage.TickedClock({ now }),
    ),
  ],
  view: (h, model) => {
    const {
      job,
      ahead = null,
      canAct = false,
      asked = null,
      disabled = false,
      error,
      canRetry = false,
      className,
    } = h.props;
    const now = h.props.now ?? model.now;
    const box = h.section
      .class(jobClass.root, className)
      .attrs({ "data-brick": "job-details", "aria-label": "Job" })
      .onMount(FollowEarlier());
    if (error || !job) {
      return box.children(
        error
          ? Notice(h, {
              alert: true,
              title: "Could not load the job",
              text: error,
              action: canRetry
                ? [
                    Button(h)
                      .on("click", JobDetailsMessage.ClickedRetry())
                      .children("Try again"),
                  ]
                : [],
            })
          : h.div
              .attr("role", "status")
              .class("flex flex-col gap-4 py-2")
              .children(
                h.span.key("says").class("sr-only").children("Loading the job"),
                h.span.key("title").class(jobClass.loading, "h-8 w-1/2"),
                h.span.key("one").class(jobClass.loading),
                h.span.key("two").class(jobClass.loading),
              ),
      );
    }
    const { title, text } = jobHeading(job, now, ahead);
    const { rows, earlier } = tryRows(job, now, model.limit);
    const actions = canAct ? actionsOf(job) : [];
    return box.children(
      h.div
        .key("head")
        .class(jobClass.head)
        .children(
          h.div
            .key("words")
            .class(jobClass.words)
            .children(
              h.h3.key("title").class(jobClass.title).children(title),
              h.p.key("text").class(jobClass.text).children(text),
            ),
          actions.length > 0
            ? h.div
                .key("actions")
                .class(jobClass.actions)
                .children(
                  actions.map((action) =>
                    Button(h, {
                      size: "md",
                      variant: action === "stop" ? "outline" : "primary",
                    })
                      .key(action)
                      .attr(
                        "aria-disabled",
                        disabled || asked !== null ? "true" : undefined,
                      )
                      .on("click", JobDetailsMessage.ClickedAction({ action }))
                      .children(
                        asked === action ? ASKED : ACTION_LABEL[action],
                      ),
                  ),
                )
            : null,
        ),
      earlier > 0
        ? h.div
            .key("earlier")
            .class(jobClass.earlier)
            .children(
              Button(h, { variant: "ghost" })
                .attr("data-more", "")
                .on("click", JobDetailsMessage.ClickedEarlier())
                .children(
                  `Show more of the ${plural(earlier, "earlier try", "earlier tries")}`,
                ),
            )
        : null,
      rows.length > 0
        ? h.ol
            .key("tries")
            .class(jobClass.tries)
            .attrs({ tabindex: "-1", "aria-label": "Tries" })
            .children(rows.map((row) => tryRow(h, row)))
        : null,
      h.dl
        .key("facts")
        .class(jobClass.facts)
        .children(
          jobFacts(job, now, model.inBrowser).map(({ name, value }, index) =>
            h.div
              .key(String(index))
              .class(jobClass.fact)
              .children(
                h.dt.key("name").class(jobClass.factName).children(name),
                h.dd.key("value").class(jobClass.factValue).children(value),
              ),
          ),
        ),
    );
  },
});
