import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { failedClass } from "../core/failed-jobs-styles";
import { formatCount, plural } from "../core/format";
import {
  againText,
  ASKED,
  groupText,
  isLongReason,
  lookText,
  reasonText,
  stillFails,
  walkReasons,
  type FailedGroup as Group,
  REASONS_AT_ONCE,
} from "../core/jobs";
import { attach } from "./attach";
import { Button } from "./button";
import { FailedGroup } from "./job-schema";
import { Notice } from "./notice";
import { nowWhile } from "./now";

export const FailedJobsProps = Schema.Struct({
  /** One for each reason. `groupFailures` makes them from jobs. */
  groups: Schema.Array(FailedGroup),
  /** Lets somebody run the jobs of a group again, which sends `RequestedRun`. Without it there is no button. */
  canRunAgain: Schema.optional(Schema.Boolean),
  /** Lets somebody look at the jobs of a group, which sends `RequestedLook`. */
  canLook: Schema.optional(Schema.Boolean),
  /** The reasons whose jobs somebody asked to run again, until your server has answered. */
  asked: Schema.optional(Schema.Array(Schema.String)),
  /** Nobody can run jobs again, such as while there is no connection. */
  disabled: Schema.optional(Schema.Boolean),
  /** The heading. */
  title: Schema.optional(Schema.String),
  /** Shows a placeholder while the groups load. */
  loading: Schema.optional(Schema.Boolean),
  /** Says why the groups could not be loaded. */
  error: Schema.optional(Schema.NullOr(Schema.String)),
  /** Adds a button to load them again, which sends `RequestedRetry`. */
  canRetry: Schema.optional(Schema.Boolean),
  /** The time to measure against, in place of the clock. For tests and still pictures. */
  now: Schema.optional(Schema.Number),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});

export const FailedJobsEvents = UiSchema.TaggedEnum({
  /** Somebody wants the jobs that failed for this reason to run again. */
  RequestedRun: { reason: Schema.String },
  /** Somebody wants to see the jobs that failed for this reason. */
  RequestedLook: { reason: Schema.String },
  /** Somebody wants to load the groups again. */
  RequestedRetry: {},
});

const FailedJobsMessage = UiSchema.TaggedEnum({
  TickedClock: { now: Schema.Number },
  ClickedRun: { reason: Schema.String },
  ClickedLook: { reason: Schema.String },
  ClickedWhole: { reason: Schema.String },
  ClickedMore: {},
  ClickedRetry: {},
});

const FollowReasons = attach("FollowReasons", walkReasons);

const FailedJobsDef = Html.component({
  name: "FailedJobs",
  props: FailedJobsProps,
  model: Schema.Struct({
    now: Schema.NullOr(Schema.Number),
    /** Set from the first tick on, also when `now` is a prop. */
    inBrowser: Schema.Boolean,
    limit: Schema.Number,
    /** The reasons that somebody wants to read in full. */
    whole: Schema.Array(Schema.String),
  }),
  message: FailedJobsMessage,
  events: FailedJobsEvents,
  restore: false,
});

const item = FailedJobsDef.fragment(
  (
    h,
    group: Group,
    now: number | null,
    inBrowser: boolean,
    isWhole: boolean,
  ) => {
    const {
      canRunAgain = false,
      canLook = false,
      asked = [],
      disabled = false,
    } = h.props;
    const { reason, count, hopeless } = group;
    const isAsked = asked.includes(reason);
    const isShort = isLongReason(group) && !isWhole;
    return h.li
      .key(reason)
      .class(failedClass.group)
      .children(
        h.div
          .key("line")
          .class(failedClass.line)
          .children(
            h.h3
              .key("reason")
              .attr("tabindex", "-1")
              .class(failedClass.reason, isShort && failedClass.short)
              .children(reasonText(group, isWhole)),
            h.span
              .key("count")
              .class(failedClass.count)
              .attr("data-some", count > 0 ? "true" : undefined)
              .children(formatCount(count)),
          ),
        isShort
          ? h.div
              .key("whole")
              .class(failedClass.whole)
              .children(
                Button(h, { variant: "ghost", size: "text" })
                  .attr("data-whole", "")
                  .on("click", FailedJobsMessage.ClickedWhole({ reason }))
                  .children("Show all of it"),
              )
          : null,
        h.p
          .key("text")
          .class(failedClass.text)
          .children(groupText(group, now, inBrowser)),
        count > 0 && (canRunAgain || canLook)
          ? h.div
              .key("actions")
              .class(failedClass.actions)
              .children(
                canRunAgain && !hopeless
                  ? Button(h, {
                      variant: stillFails(group, now) ? "outline" : "primary",
                    })
                      .key("again")
                      .attr(
                        "aria-disabled",
                        disabled || isAsked ? "true" : undefined,
                      )
                      .on("click", FailedJobsMessage.ClickedRun({ reason }))
                      .children(isAsked ? ASKED : againText(group))
                  : null,
                canLook
                  ? Button(h)
                      .key("look")
                      .on("click", FailedJobsMessage.ClickedLook({ reason }))
                      .children(lookText(group))
                  : null,
              )
          : null,
      );
  },
);

/** What failed, by its reason, and how it went when it ran again. */
export const FailedJobs = FailedJobsDef.make({
  init: () => ({
    now: null,
    inBrowser: false,
    limit: REASONS_AT_ONCE,
    whole: [],
  }),
  update: {
    TickedClock: ($, { now }) => $.evolve({ now, inBrowser: true }),
    ClickedRun: ($, { reason }) =>
      $.props.disabled || $.props.asked?.includes(reason)
        ? $.model
        : $.emit(FailedJobsEvents.RequestedRun({ reason })),
    ClickedLook: ($, { reason }) =>
      $.emit(FailedJobsEvents.RequestedLook({ reason })),
    ClickedWhole: ($, { reason }) =>
      $.set({ ...$.model, whole: [...$.model.whole, reason] }),
    ClickedMore: ($) => $.evolve({ limit: (limit) => limit + REASONS_AT_ONCE }),
    ClickedRetry: ($) => $.emit(FailedJobsEvents.RequestedRetry()),
  },
  subscriptions: ({ props }) => [
    nowWhile(props.now === undefined, (now) =>
      FailedJobsMessage.TickedClock({ now }),
    ),
  ],
  view: (h, model) => {
    const {
      groups,
      title = "Failed",
      loading = false,
      error,
      canRetry = false,
      className,
    } = h.props;
    const now = h.props.now ?? model.now;
    const { limit } = model;
    const total = groups.reduce((sum, { count }) => sum + count, 0);
    return h.section
      .class(failedClass.root, className)
      .attrs({ "data-brick": "failed-jobs", "aria-label": title })
      .onMount(FollowReasons())
      .children(
        h.header
          .key("head")
          .class(failedClass.head)
          .children(
            h.h2.key("title").class(failedClass.title).children(title),
            total > 0 && !loading && !error
              ? h.p
                  .key("total")
                  .class(failedClass.total)
                  .children(plural(total, "job"))
              : null,
          ),
        error
          ? Notice(h, {
              alert: true,
              title: "Could not load what failed",
              text: error,
              action: canRetry
                ? [
                    Button(h)
                      .on("click", FailedJobsMessage.ClickedRetry())
                      .children("Try again"),
                  ]
                : [],
            })
          : loading
            ? h.div
                .key("loading")
                .attr("role", "status")
                .children(
                  h.span.class("sr-only").children("Loading what failed"),
                  ["one", "two"].map((key) =>
                    h.div
                      .key(key)
                      .class(failedClass.waiting)
                      .children(h.div.class(failedClass.loading)),
                  ),
                )
            : groups.length === 0
              ? Notice(h, { title: "Nothing failed" })
              : h.ul
                  .key("groups")
                  .children(
                    groups
                      .slice(0, limit)
                      .map((group) =>
                        item(
                          h,
                          group,
                          now,
                          model.inBrowser,
                          model.whole.includes(group.reason),
                        ),
                      ),
                  ),
        !error && !loading && groups.length > limit
          ? h.div
              .key("more")
              .class(failedClass.more)
              .children(
                Button(h, { variant: "ghost" })
                  .attr("data-more", "")
                  .on("click", FailedJobsMessage.ClickedMore())
                  .children(
                    `Show more of the ${plural(groups.length - limit, "other reason")}`,
                  ),
              )
          : null,
      );
  },
});
