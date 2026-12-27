import { Effect, Queue, Schema, Stream } from "effect";
import { Command, Subscription, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { errorMessage } from "../core/format";
import {
  findJobs,
  isLongTitle,
  jobsAhead,
  jobsHeadline,
  lastsText,
} from "../core/jobs";
import { jobsFeed } from "../core/jobs-example";
import {
  askedAction,
  askedOf,
  requestKey,
  type JobsRequest,
  type JobsSnapshot,
} from "../core/jobs-feed";
import { BARE, jobsScreenClass, ON_ROW } from "../core/jobs-screen-styles";
import { FailedJobs } from "./failed-jobs";
import { JobDetails } from "./job-details";
import { JobList } from "./job-list";
import { JobSchedule } from "./job-schedule";
import {
  FailedGroup,
  Job,
  JobAction,
  JobCounts,
  JobQueue,
  JobState,
  Schedule,
} from "./job-schema";
import { nowWhile } from "./now";
import { QueueOverview } from "./queue-overview";
import { remember } from "./remember";

export const JobsScreenProps = Schema.Struct({
  /** Stops at what is there now. */
  paused: Schema.optional(Schema.Boolean),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});

const Snapshot: Schema.Codec<JobsSnapshot> = Schema.Struct({
  now: Schema.Number,
  disconnectedAt: Schema.NullOr(Schema.Number),
  queues: Schema.Array(JobQueue),
  jobs: Schema.Array(Job),
  counts: JobCounts,
  queueCounts: Schema.Record(Schema.String, JobCounts),
  failures: Schema.Array(FailedGroup),
  schedules: Schema.Array(Schedule),
});
const Request: Schema.Codec<JobsRequest> = Schema.Union([
  Schema.Struct({
    type: Schema.Literal("queue"),
    name: Schema.String,
    paused: Schema.Boolean,
  }),
  Schema.Struct({
    type: Schema.Literal("job"),
    id: Schema.String,
    action: JobAction,
  }),
  Schema.Struct({ type: Schema.Literal("failed"), reason: Schema.String }),
  Schema.Struct({
    type: Schema.Literal("schedule"),
    id: Schema.String,
    missedAt: Schema.NullOr(Schema.Number),
  }),
]);

const JobsScreenMessage = UiSchema.TaggedEnum({
  ReceivedJobs: { snapshot: Snapshot },
  TickedClock: { clock: Schema.Number },
  ChoseQueue: { queue: Schema.NullOr(Schema.String) },
  ChoseState: { state: Schema.NullOr(JobState) },
  UpdatedSearch: { search: Schema.String },
  LookedAt: { reason: Schema.String },
  ShowedAll: {},
  OpenedJob: { id: Schema.NullOr(Schema.String) },
  AskedServer: { request: Request },
  SettledRequest: { key: Schema.String, error: Schema.NullOr(Schema.String) },
});

const followFeed = Subscription.make("feed", [], () =>
  Stream.callback<typeof JobsScreenMessage.Type>((queue) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        const send = () =>
          Queue.offerUnsafe(
            queue,
            JobsScreenMessage.ReceivedJobs({ snapshot: jobsFeed.get() }),
          );
        const stop = jobsFeed.subscribe(send);
        // Another screen may have moved it on.
        send();
        return stop;
      }),
      (stop) => Effect.sync(stop),
    ),
  ),
);

const AskServer = Command.make(
  "AskServer",
  { args: { request: Request } },
  ({ request }) =>
    Effect.tryPromise({
      try: () => jobsFeed.ask(request),
      catch: errorMessage,
    }).pipe(
      Effect.match({ onSuccess: () => null, onFailure: (error) => error }),
      Effect.map((error) =>
        JobsScreenMessage.SettledRequest({ key: requestKey(request), error }),
      ),
    ),
);

const found = remember(findJobs);

/** Which queues are behind, what every job is doing, and what failed. */
export const JobsScreen = Html.component({
  name: "JobsScreen",
  props: JobsScreenProps,
  model: Schema.Struct({
    snapshot: Snapshot,
    /** Until the first jobs are here, it is the time of what is drawn. */
    isFirst: Schema.Boolean,
    clock: Schema.NullOr(Schema.Number),
    queue: Schema.NullOr(Schema.String),
    state: Schema.NullOr(JobState),
    search: Schema.String,
    /** Only the jobs that failed for this reason. */
    reason: Schema.NullOr(Schema.String),
    openId: Schema.NullOr(Schema.String),
    /** What the server has not answered yet, by its `requestKey`. */
    asked: Schema.Array(Schema.String),
    refused: Schema.NullOr(Schema.String),
  }),
  message: JobsScreenMessage,
}).make({
  init: ($) => {
    // Paused, nothing brings the newer ones, and another screen may have them.
    const snapshot = $.props.paused ? jobsFeed.get() : jobsFeed.first;
    return {
      snapshot,
      isFirst: snapshot === jobsFeed.first,
      clock: null,
      queue: null,
      state: null,
      search: "",
      reason: null,
      // A job that is tried again, to have something to look at.
      openId:
        jobsFeed.first.jobs.find(({ state }) => state === "retrying")?.id ??
        null,
      asked: [],
      refused: null,
    };
  },
  update: {
    ReceivedJobs: ($, { snapshot }) =>
      $.set({
        ...$.model,
        snapshot,
        isFirst: jobsFeed.get() === jobsFeed.first,
      }),
    TickedClock: ($, { clock }) => $.evolve({ clock }),
    ChoseQueue: ($, { queue }) =>
      $.set({ ...$.model, queue, reason: null, openId: null }),
    ChoseState: ($, { state }) =>
      $.set({ ...$.model, state, reason: null, openId: null }),
    UpdatedSearch: ($, { search }) =>
      $.set({ ...$.model, search, openId: null }),
    LookedAt: ($, { reason }) =>
      $.set({
        ...$.model,
        queue: null,
        state: "failed",
        search: "",
        reason,
        openId: null,
      }),
    ShowedAll: ($) =>
      $.set({
        ...$.model,
        queue: null,
        state: null,
        search: "",
        reason: null,
        openId: null,
      }),
    OpenedJob: ($, { id }) => $.evolve({ openId: id }),
    // It says "Asked" until the server has answered. The next snapshot has the result.
    AskedServer: ($, { request }) => {
      const key = requestKey(request);
      if ($.model.asked.includes(key)) return $.model;
      return $.set({
        ...$.model,
        asked: [...$.model.asked, key],
        refused: null,
      }).run(AskServer.make({ request }));
    },
    SettledRequest: ($, { key, error }) =>
      $.set({
        ...$.model,
        asked: $.model.asked.filter((each) => each !== key),
        refused: error ?? $.model.refused,
      }),
  },
  subscriptions: ({ props }) => [
    !props.paused && followFeed,
    !props.paused &&
      nowWhile(true, (clock) => JobsScreenMessage.TickedClock({ clock })),
  ],
  view: (h, model) => {
    const { paused = false, className } = h.props;
    const {
      snapshot,
      isFirst,
      queue,
      state,
      search,
      reason,
      openId,
      asked,
      refused,
    } = model;
    const {
      now,
      disconnectedAt,
      queues,
      jobs,
      counts,
      queueCounts,
      failures,
      schedules,
    } = snapshot;
    const isStill = paused || isFirst;
    const loading = isFirst && queues.length === 0;
    // What the server did would not show while the screen holds still.
    const isOff = paused || disconnectedAt !== null;
    const clock = isStill ? now : model.clock;
    // Without a connection the numbers stay at the time that they are from.
    const at = isStill || isOff ? now : undefined;

    const isNarrowed =
      queue !== null || reason !== null || search.trim() !== "";
    const headline = loading
      ? { title: "Loading the queues", text: "", said: "Loading the queues" }
      : jobsHeadline(
          { queues, jobs, failures, stepMs: jobsFeed.stepMs, disconnectedAt },
          clock,
        );
    const open = openId === null ? null : jobs.find(({ id }) => id === openId);
    const ahead = open?.state === "waiting" ? jobsAhead(jobs, open) : null;
    const bars = Math.max(0, ...queues.map(({ history }) => history.length));
    const ask = (request: JobsRequest) =>
      JobsScreenMessage.AskedServer({ request });

    return h.div.class(jobsScreenClass.root, className).children(
      h.div.class(jobsScreenClass.grid).children(
        h.header
          .key("head")
          .class(jobsScreenClass.head, jobsScreenClass.wide)
          .children(
            h.h2
              .key("title")
              .class(jobsScreenClass.title)
              .attr(
                "data-long",
                isLongTitle(headline.title) ? "true" : undefined,
              )
              .children(headline.title),
            h.p
              .key("said")
              .class("sr-only")
              .attr("aria-live", "polite")
              .children(headline.said),
            h.p.key("text").class(jobsScreenClass.text).children(headline.text),
            h.p
              .key("refused")
              .class(jobsScreenClass.refused)
              .attr("role", "alert")
              .children(
                refused === null ? null : `That did not work. ${refused}`,
              ),
          ),
        QueueOverview(h, {
          props: {
            queues,
            historyLabel: `Waiting, the last ${lastsText(bars * jobsFeed.stepMs)}`,
            chosen: queue,
            canChoose: true,
            canPause: true,
            asked: askedOf(asked, "queue"),
            disabled: isOff,
            loading,
            now: at,
            className: `${BARE} ${jobsScreenClass.wide}`,
          },
          onEmit: {
            RequestedQueue: ({ name }) =>
              JobsScreenMessage.ChoseQueue({ queue: name }),
            RequestedPause: (event) =>
              ask({ type: "queue", name: event.name, paused: event.paused }),
            RequestedRetry: () => undefined,
          },
        }),
        JobList(h, {
          props: {
            jobs: isNarrowed
              ? found(jobs, search, queue, reason, openId)
              : jobs,
            counts:
              reason !== null || search.trim() !== ""
                ? undefined
                : queue === null
                  ? counts
                  : queueCounts[queue],
            state,
            canFilter: true,
            search,
            canSearch: true,
            queue,
            reason,
            canShowAll: isNarrowed || state !== null,
            openId,
            canOpen: true,
            loading,
            now: at,
            className: BARE,
          },
          slots: {
            // A list, because TypeScript 6 gives up on the type of one element.
            detail: open
              ? [
                  JobDetails(h, {
                    key: open.id,
                    props: {
                      job: open,
                      ahead,
                      canAct: true,
                      asked: askedAction(asked, open.id),
                      disabled: isOff,
                      now: at,
                      className: ON_ROW,
                    },
                    onEmit: {
                      RequestedAction: ({ action }) =>
                        ask({ type: "job", id: open.id, action }),
                      RequestedRetry: () => undefined,
                    },
                  }),
                ]
              : [],
          },
          onEmit: {
            RequestedState: (event) =>
              JobsScreenMessage.ChoseState({ state: event.state }),
            RequestedSearch: (event) =>
              JobsScreenMessage.UpdatedSearch({ search: event.search }),
            RequestedAll: () => JobsScreenMessage.ShowedAll(),
            RequestedOpen: ({ id }) => JobsScreenMessage.OpenedJob({ id }),
            RequestedRetry: () => undefined,
          },
        }),
        h.div
          .key("side")
          .class(jobsScreenClass.side)
          .children(
            FailedJobs(h, {
              props: {
                groups: failures,
                canRunAgain: true,
                canLook: true,
                asked: askedOf(asked, "failed"),
                disabled: isOff,
                loading,
                now: at,
                className: BARE,
              },
              onEmit: {
                RequestedRun: ({ reason }) => ask({ type: "failed", reason }),
                RequestedLook: ({ reason }) =>
                  JobsScreenMessage.LookedAt({ reason }),
                RequestedRetry: () => undefined,
              },
            }),
            JobSchedule(h, {
              props: {
                schedules,
                canRun: true,
                asked: askedOf(asked, "schedule"),
                disabled: isOff,
                loading,
                now: at,
                className: BARE,
              },
              onEmit: {
                RequestedRun: ({ id, missedAt }) =>
                  ask({ type: "schedule", id, missedAt }),
                RequestedRetry: () => undefined,
              },
            }),
          ),
      ),
    );
  },
});
