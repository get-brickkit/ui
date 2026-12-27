import { Effect, Queue, Schema, Stream } from "effect";
import { Mount, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { texture } from "../core/dither";
import { formatCount, revealHidden } from "../core/format";
import {
  RUN_FILL,
  RUN_LEVEL,
  scheduleClass,
} from "../core/job-schedule-styles";
import {
  ASKED,
  isOverdue,
  missedRun,
  nextText,
  runAt,
  runForKey,
  runKey,
  RUNS_SHOWN,
  runText,
  runsWidth,
  SCHEDULES_AT_ONCE,
  scheduleText,
  walkMore,
  type Schedule as Plan,
  type ScheduledRun,
} from "../core/jobs";
import { TONE_TEXT } from "../core/styles";
import { attach } from "./attach";
import { Button } from "./button";
import { Schedule } from "./job-schema";
import { Notice } from "./notice";
import { nowWhile } from "./now";

export const JobScheduleProps = Schema.Struct({
  /** What runs by the clock, in your order. */
  schedules: Schema.Array(Schedule),
  /** Lets somebody start one now, which sends `RequestedRun`. Without it there is no button. */
  canRun: Schema.optional(Schema.Boolean),
  /** The ids that somebody asked to run, until your server has answered. */
  asked: Schema.optional(Schema.Array(Schema.String)),
  /** Nobody can press the buttons, such as while there is no connection. */
  disabled: Schema.optional(Schema.Boolean),
  /** The heading. */
  title: Schema.optional(Schema.String),
  /** Shows a placeholder while the schedule loads. */
  loading: Schema.optional(Schema.Boolean),
  /** Says why the schedule could not be loaded. */
  error: Schema.optional(Schema.NullOr(Schema.String)),
  /** Adds a button to load it again, which sends `RequestedRetry`. */
  canRetry: Schema.optional(Schema.Boolean),
  /** The time to measure against, in place of the clock. For tests and still pictures. */
  now: Schema.optional(Schema.Number),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});

export const JobScheduleEvents = UiSchema.TaggedEnum({
  /** Somebody wants to start one now. `missedAt` is the time of the missed run that it makes up for, or null. */
  RequestedRun: {
    id: Schema.String,
    missedAt: Schema.NullOr(Schema.Number),
  },
  /** Somebody wants to load the schedule again. */
  RequestedRetry: {},
});

/** The run that is read out, by its `runKey`, so a new one does not change it. */
const Reading = Schema.Struct({ id: Schema.String, key: Schema.String });
const JobScheduleMessage = UiSchema.TaggedEnum({
  TickedClock: { now: Schema.Number },
  ReadRun: { reading: Schema.NullOr(Reading) },
  ClickedRun: { id: Schema.String, missedAt: Schema.NullOr(Schema.Number) },
  ClickedMore: {},
  ClickedRetry: {},
});

const TEXTURE = Object.fromEntries(
  Object.entries(RUN_LEVEL).map(([state, level]) => [
    state,
    level === null ? {} : texture(level, 8),
  ]),
) as Record<ScheduledRun["state"], ReturnType<typeof texture>>;

const FollowRuns = Mount.makeStream(
  "FollowRuns",
  { args: { count: Schema.Number } },
  (node: HTMLElement, first, changes) =>
    Stream.callback<{ readonly run: number | null }>(
      Effect.fnUntraced(function* (queue) {
        let { count } = first;
        const listen = (event: PointerEvent) => {
          // A finger that only touches reads a run. Moving up or down scrolls.
          if (event.pointerType !== "mouse" && event.type === "pointerleave") {
            return;
          }
          const run = /leave|cancel/.test(event.type)
            ? null
            : runAt(node.getBoundingClientRect(), event.clientX, count);
          Queue.offerUnsafe(queue, { run });
        };
        const events = [
          "pointerdown",
          "pointermove",
          "pointerleave",
          "pointercancel",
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
          Effect.sync(() => ({ count } = next)),
        ).pipe(Effect.forkScoped);
      }),
    ),
);

const FollowMore = attach("FollowMoreSchedules", (node) =>
  walkMore(node, SCHEDULES_AT_ONCE),
);

const JobScheduleDef = Html.component({
  name: "JobSchedule",
  props: JobScheduleProps,
  model: Schema.Struct({
    now: Schema.NullOr(Schema.Number),
    /** Set from the first tick on, also when `now` is a prop. */
    inBrowser: Schema.Boolean,
    reading: Schema.NullOr(Reading),
    limit: Schema.Number,
  }),
  message: JobScheduleMessage,
  events: JobScheduleEvents,
  restore: false,
});

const item = JobScheduleDef.fragment(
  (
    h,
    all: Plan,
    now: number | null,
    inBrowser: boolean,
    reading: string | null,
  ) => {
    const { canRun = false, asked = [], disabled = false } = h.props;
    const schedule = { ...all, runs: all.runs.slice(-RUNS_SHOWN) };
    const { id, runs } = schedule;
    const last = runs.length - 1;
    const found = runs.findIndex((_, index) => runKey(runs, index) === reading);
    const active = found < 0 ? null : found;
    const read = (index: number | null) =>
      JobScheduleMessage.ReadRun({
        reading: index === null ? null : { id, key: runKey(runs, index) },
      });
    const name = revealHidden(schedule.name);
    const { text, tone } = scheduleText(schedule, inBrowser);
    const missed = missedRun(schedule);
    const isAsked = asked.includes(id);
    return h.li
      .key(id)
      .class(scheduleClass.item)
      .children(
        h.div
          .key("line")
          .class(scheduleClass.line)
          .children(
            h.h3
              .key("name")
              .attr("tabindex", "-1")
              .class(scheduleClass.name)
              .children(name),
            h.span
              .key("next")
              .class(
                scheduleClass.next,
                isOverdue(schedule, now)
                  ? scheduleClass.late
                  : "text-muted-foreground",
              )
              .children(nextText(schedule, now)),
          ),
        runs.length > 0
          ? h.div
              .key("runs")
              .class(scheduleClass.runs)
              .style({ maxWidth: runsWidth(runs.length) })
              .attrs({
                role: "slider",
                tabindex: "0",
                "aria-label": `Runs of ${name}`,
                "aria-valuemin": "1",
                "aria-valuemax": String(runs.length),
                "aria-valuenow": String((active ?? last) + 1),
                "aria-valuetext": runText(schedule, active ?? last, inBrowser),
              })
              .onMount(
                FollowRuns({ count: runs.length }).pipe(
                  Mount.map(({ run }) => read(run)),
                ),
              )
              .on(
                "keydown",
                ({ key, alt, ctrl, meta }) => {
                  if (alt || ctrl || meta) return undefined;
                  const to = runForKey(key, active ?? last, runs.length);
                  return to === null ? undefined : read(to);
                },
                { preventDefault: true },
              )
              .on("focus", ({ focusVisible }) =>
                focusVisible ? read(last) : undefined,
              )
              .on("blur", read(null))
              .children(
                runs.map((run, index) =>
                  h.i
                    .key(runKey(runs, index))
                    .class(scheduleClass.run)
                    .attrs({
                      "aria-hidden": "true",
                      "data-active": index === active ? "true" : undefined,
                    })
                    .children(
                      h.u.class(RUN_FILL[run.state]).style(TEXTURE[run.state]),
                    ),
                ),
              )
          : null,
        h.div
          .key("foot")
          .class(scheduleClass.foot)
          .children(
            h.p
              .key("text")
              .class(
                scheduleClass.text,
                active === null ? TONE_TEXT[tone] : "text-foreground",
              )
              .children(
                active === null ? text : runText(schedule, active, inBrowser),
              ),
            canRun
              ? Button(h)
                  .key("run")
                  .attr(
                    "aria-disabled",
                    disabled || isAsked ? "true" : undefined,
                  )
                  .on(
                    "click",
                    JobScheduleMessage.ClickedRun({
                      id,
                      missedAt: missed?.at ?? null,
                    }),
                  )
                  .children(
                    isAsked ? ASKED : missed ? "Run the missed one" : "Run now",
                    h.span.class("sr-only").children(` ${name}`),
                  )
              : null,
          ),
      );
  },
);

/** What runs by the clock, with its last runs and the ones that never started. */
export const JobSchedule = JobScheduleDef.make({
  init: () => ({
    now: null,
    inBrowser: false,
    reading: null,
    limit: SCHEDULES_AT_ONCE,
  }),
  update: {
    TickedClock: ($, { now }) => $.evolve({ now, inBrowser: true }),
    ReadRun: ($, { reading }) => $.set({ ...$.model, reading }),
    ClickedRun: ($, event) =>
      $.props.disabled || $.props.asked?.includes(event.id)
        ? $.model
        : $.emit(JobScheduleEvents.RequestedRun(event)),
    ClickedMore: ($) =>
      $.evolve({ limit: (limit) => limit + SCHEDULES_AT_ONCE }),
    ClickedRetry: ($) => $.emit(JobScheduleEvents.RequestedRetry()),
  },
  subscriptions: ({ props }) => [
    nowWhile(props.now === undefined, (now) =>
      JobScheduleMessage.TickedClock({ now }),
    ),
  ],
  view: (h, model) => {
    const {
      schedules,
      title = "Schedule",
      loading = false,
      error,
      canRetry = false,
      className,
    } = h.props;
    const now = h.props.now ?? model.now;
    const { inBrowser, reading } = model;
    return h.section
      .class(scheduleClass.root, className)
      .attrs({ "data-brick": "job-schedule", "aria-label": title })
      .onMount(FollowMore())
      .children(
        h.h2.key("title").class(scheduleClass.head).children(title),
        error
          ? Notice(h, {
              alert: true,
              title: "Could not load the schedule",
              text: error,
              action: canRetry
                ? [
                    Button(h)
                      .on("click", JobScheduleMessage.ClickedRetry())
                      .children("Try again"),
                  ]
                : [],
            })
          : loading
            ? h.div
                .key("loading")
                .attr("role", "status")
                .children(
                  h.span.class("sr-only").children("Loading the schedule"),
                  ["one", "two", "three"].map((key) =>
                    h.div
                      .key(key)
                      .class(scheduleClass.waiting)
                      .children(h.div.class(scheduleClass.loading)),
                  ),
                )
            : schedules.length === 0
              ? Notice(h, { title: "Nothing runs by the clock" })
              : h.ul
                  .key("schedules")
                  .children(
                    schedules
                      .slice(0, model.limit)
                      .map((each) =>
                        item(
                          h,
                          each,
                          now,
                          inBrowser,
                          reading?.id === each.id ? reading.key : null,
                        ),
                      ),
                  ),
        !error && !loading && schedules.length > model.limit
          ? h.div
              .key("more")
              .class(scheduleClass.more)
              .children(
                Button(h, { variant: "ghost" })
                  .attr("data-more", "")
                  .on("click", JobScheduleMessage.ClickedMore())
                  .children(
                    `Show more of the ${formatCount(schedules.length - model.limit)} left`,
                  ),
              )
          : null,
      );
  },
});
