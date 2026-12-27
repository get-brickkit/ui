import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { formatCount, plural, revealHidden } from "../core/format";
import { jobListClass } from "../core/job-list-styles";
import {
  countJobs,
  heldJobs,
  isSameList,
  JOB_LABEL,
  JOB_STATES,
  JOB_TONE,
  JOBS_AT_ONCE,
  jobText,
  ORDER_TEXT,
  readJobs,
  reasonText,
  sortJobs,
  tookText,
  walkJobs,
  type HeldJobs,
  type Job as Work,
} from "../core/jobs";
import { onShortcut, SHORTCUTS } from "../core/kbd";
import { NOT_READING } from "../core/long-list";
import { statusClass } from "../core/styles";
import { attach } from "./attach";
import { Button } from "./button";
import { Job, JobCounts, JobState } from "./job-schema";
import { Kbd } from "./kbd";
import { Notice } from "./notice";
import { nowWhile } from "./now";
import { remember } from "./remember";

export const JobListProps = Schema.Struct({
  /** The jobs. The ones that wait are in the order that they run in, and the others in any. `findJobs` picks the ones that a search means. */
  jobs: Schema.Array(Job),
  /** How many there are of each state, when not all of them are loaded. */
  counts: Schema.optional(JobCounts),
  /** Shows only the jobs of this state. Null for all that have started. */
  state: Schema.optional(Schema.NullOr(JobState)),
  /** Lets somebody choose a state, which sends `RequestedState`. */
  canFilter: Schema.optional(Schema.Boolean),
  /** What somebody searches for. */
  search: Schema.optional(Schema.String),
  /** Adds a search, which sends `RequestedSearch`. */
  canSearch: Schema.optional(Schema.Boolean),
  /** The queue that the jobs are of, when it is only one. */
  queue: Schema.optional(Schema.NullOr(Schema.String)),
  /** The reason that the jobs failed for, when it is only one. */
  reason: Schema.optional(Schema.NullOr(Schema.String)),
  /** Adds a button to show the jobs of every queue, state and search again, which sends `RequestedAll`. */
  canShowAll: Schema.optional(Schema.Boolean),
  /** The job that is open. */
  openId: Schema.optional(Schema.NullOr(Schema.String)),
  /** Lets somebody open a job, which sends `RequestedOpen`. Without it the list only shows. */
  canOpen: Schema.optional(Schema.Boolean),
  /** Names the list for a screen reader. */
  label: Schema.optional(Schema.String),
  /** Shows a placeholder while the jobs load. */
  loading: Schema.optional(Schema.Boolean),
  /** Says why the jobs could not be loaded. Jobs you still pass stay in view. */
  error: Schema.optional(Schema.NullOr(Schema.String)),
  /** Adds a button to load them again, which sends `RequestedRetry`. */
  canRetry: Schema.optional(Schema.Boolean),
  /** The time to measure against, in place of the clock. For tests and still pictures. */
  now: Schema.optional(Schema.Number),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});
type Props = typeof JobListProps.Type;

export const JobListEvents = UiSchema.TaggedEnum({
  /** Somebody chose a state. Null when they took it back. */
  RequestedState: { state: Schema.NullOr(JobState) },
  /** Somebody typed in the search. */
  RequestedSearch: { search: Schema.String },
  /** Somebody wants to see the jobs of every queue, state and search. */
  RequestedAll: {},
  /** Somebody opened a job. Null when they closed it. */
  RequestedOpen: { id: Schema.NullOr(Schema.String) },
  /** Somebody wants to load the jobs again. */
  RequestedRetry: {},
});

const Held: Schema.Codec<HeldJobs> = Schema.Struct({
  list: Schema.Array(Schema.String),
  state: Schema.NullOr(JobState),
  search: Schema.String,
  queue: Schema.NullOr(Schema.String),
  reason: Schema.NullOr(Schema.String),
  awaits: Schema.optional(Schema.Boolean),
});

const JobListMessage = UiSchema.TaggedEnum({
  TickedClock: { now: Schema.Number },
  EnteredPointer: {},
  LeftPointer: {},
  FocusedRow: {},
  LeftList: {},
  /** Other jobs came in, or somebody asked for another list. */
  ChangedList: {},
  ClickedNew: {},
  /** With how many rows there are now. */
  ClickedMore: { drawn: Schema.Number },
  ClickedJob: { id: Schema.String },
  ClickedState: { state: JobState },
  TypedSearch: { search: Schema.String },
  ClickedAll: {},
  ClickedRetry: {},
});

const JobListModel = Schema.Struct({
  now: Schema.NullOr(Schema.Number),
  view: Schema.Struct({ first: Schema.Number, count: Schema.Number }),
  pointer: Schema.Boolean,
  keyboard: Schema.Boolean,
  held: Schema.NullOr(Held),
  /** How many rows somebody asked for, and of which list. */
  more: Schema.Struct({ of: Held, limit: Schema.Number }),
});
type Model = typeof JobListModel.Type;

const JobListDef = Html.component({
  name: "JobList",
  props: JobListProps,
  model: JobListModel,
  message: JobListMessage,
  events: JobListEvents,
  /** What to show under the job that is open, such as its details. */
  slots: ["detail"],
  restore: false,
});

const FollowKeys = attach("FollowJobKeys", walkJobs);
const FollowShortcut = attach("FollowJobSearch", (node) => {
  const input = node as HTMLInputElement;
  return onShortcut(input, "find", () => {
    input.focus();
    input.select();
  });
});

const sorted = remember(sortJobs);
const listOf = remember(
  (
    list: readonly Work[],
    state: HeldJobs["state"],
    search: string,
    queue: string | null,
    reason: string | null,
  ): HeldJobs => ({
    list: list.map(({ id }) => id),
    state,
    search,
    queue,
    reason,
  }),
);
const latestOf = ({
  jobs,
  state = null,
  search = "",
  queue = null,
  reason = null,
}: Props) => listOf(sorted(jobs, state), state, search, queue, reason);
const heldIn = remember(heldJobs);
const counted = remember(countJobs);

/** What somebody reads stays where it is. */
const settle = (model: Model, props: Props): Model => {
  const reading = readJobs(
    model,
    latestOf(props),
    props.jobs,
    props.openId ?? null,
  );
  return reading === model ? model : { ...model, ...reading };
};

const rowOf = <M>(
  h: Html.H<M>,
  job: Work,
  now: number | null,
  open: boolean,
  press: M | null,
  /** The keys are in the list. */
  focused: M,
) => {
  const inside = [
    h.span
      .key("words")
      .class(jobListClass.words)
      .children(
        h.span
          .key("title")
          .class(jobListClass.title)
          .children(
            h.span
              .key("name")
              .class(jobListClass.name)
              .attr("title", revealHidden(job.name))
              .children(revealHidden(job.name)),
            " ",
            h.span
              .key("id")
              .class(jobListClass.id)
              .attr("title", revealHidden(job.id))
              .children(revealHidden(job.id)),
          ),
        " ",
        h.span.key("text").class(jobListClass.text).children(jobText(job, now)),
      ),
    " ",
    h.span.key("took").class(jobListClass.took).children(tookText(job, now)),
    " ",
    h.span
      .key("state")
      .class(jobListClass.now)
      .children(
        h.span
          .class(statusClass(JOB_TONE[job.state]))
          .children(JOB_LABEL[job.state]),
      ),
  ];
  return press === null
    ? h.div.key("row").class(jobListClass.row).children(inside)
    : h.button
        .key("row")
        .class(jobListClass.row, jobListClass.press)
        .attrs({
          type: "button",
          "data-job": "",
          "aria-expanded": `${open}`,
        })
        .on("click", press)
        .on("focus", ({ focusVisible }) => (focusVisible ? focused : undefined))
        .children(inside);
};

const placeholder = <M>(h: Html.H<M>) =>
  h.div
    .key("loading")
    .attr("role", "status")
    .children(
      h.span.class("sr-only").children("Loading the jobs"),
      Array.from({ length: 6 }, (_, index) =>
        h.div
          .key(String(index))
          .class(jobListClass.waiting)
          .children(h.span.class(jobListClass.loading)),
      ),
    );

const states = JobListDef.fragment((h) => {
  const { jobs, counts, state = null, canFilter = false } = h.props;
  const known = counts ?? counted(jobs);
  return h.div
    .key("states")
    .class(jobListClass.states)
    .attrs({ role: "group", "aria-label": "State" })
    .children(
      JOB_STATES.map((each) => {
        const text = [
          h.span
            .key("count")
            .class(jobListClass.count)
            .children(formatCount(known[each])),
          " ",
          JOB_LABEL[each],
        ];
        return canFilter
          ? h.button
              .key(each)
              .class(jobListClass.state)
              .attrs({
                type: "button",
                "aria-pressed": `${state === each}`,
                "data-chosen": state === each ? "true" : undefined,
              })
              .on("click", JobListMessage.ClickedState({ state: each }))
              .children(text)
          : h.span
              .key(each)
              .class("text-[0.8125rem] text-muted-foreground")
              .children(text);
      }),
    );
});

const retry = JobListDef.fragment((h, size: "sm" | "text") =>
  h.props.canRetry
    ? Button(h, size === "text" ? { variant: "ghost", size } : {})
        .on("click", JobListMessage.ClickedRetry())
        .children("Try again")
    : null,
);

/** Jobs with their state. The order stays as it is while somebody reads. */
export const JobList = JobListDef.make({
  // A list can begin with a job open, and holds its order from then on.
  init: ($) =>
    settle(
      {
        ...NOT_READING,
        now: null,
        more: { of: latestOf($.props), limit: JOBS_AT_ONCE },
      },
      $.props,
    ),
  update: ($, message) => {
    const { model, props } = $;
    const next = (fields: Partial<Model>) =>
      settle({ ...model, ...fields }, props);
    return JobListMessage.match(message, {
      TickedClock: ({ now }) => $.set({ ...model, now }),
      EnteredPointer: () => next({ pointer: true }),
      LeftPointer: () => next({ pointer: false }),
      FocusedRow: () => next({ keyboard: true }),
      LeftList: () => next({ keyboard: false }),
      ChangedList: () => next({}),
      ClickedNew: () =>
        $.set({ ...model, held: latestOf(props) }).emit(
          JobListEvents.RequestedOpen({ id: null }),
        ),
      ClickedMore: ({ drawn }) =>
        $.set({
          ...model,
          more: { of: latestOf(props), limit: drawn + JOBS_AT_ONCE },
        }),
      ClickedJob: ({ id }) =>
        $.emit(
          JobListEvents.RequestedOpen({ id: props.openId === id ? null : id }),
        ),
      ClickedState: ({ state }) =>
        $.emit(
          JobListEvents.RequestedState({
            state: props.state === state ? null : state,
          }),
        ),
      TypedSearch: ({ search }) =>
        $.emit(JobListEvents.RequestedSearch({ search })),
      ClickedAll: () => $.emit(JobListEvents.RequestedAll()),
      ClickedRetry: () => $.emit(JobListEvents.RequestedRetry()),
    });
  },
  onPropsChange: (props, before) =>
    props.jobs === before.jobs &&
    props.state === before.state &&
    props.search === before.search &&
    props.queue === before.queue &&
    props.reason === before.reason &&
    props.openId === before.openId
      ? undefined
      : JobListMessage.ChangedList(),
  subscriptions: ({ props }) => [
    props.now === undefined &&
      nowWhile(true, (now) => JobListMessage.TickedClock({ now })),
  ],
  view: (h, held) => {
    const {
      jobs,
      state = null,
      search = "",
      canSearch = false,
      queue = null,
      reason = null,
      canShowAll = false,
      openId = null,
      canOpen = false,
      label = "Jobs",
      loading = false,
      error,
      className,
    } = h.props;
    const model = settle(held, h.props);
    const now = h.props.now ?? model.now;
    const latest = latestOf(h.props);
    const { shown, fresh } = heldIn(
      jobs,
      sorted(jobs, state),
      model.held?.list ?? null,
    );
    const limit = isSameList(model.more.of, latest)
      ? model.more.limit
      : JOBS_AT_ONCE;
    const open = shown.findIndex(({ id }) => id === openId);
    const drawn = shown.slice(0, Math.max(limit, open + 1));
    const isNarrowed =
      state !== null ||
      search.trim() !== "" ||
      queue !== null ||
      reason !== null;
    const showAll = (size: "sm" | "text") =>
      Button(h, size === "text" ? { variant: "ghost", size } : {})
        .key("all")
        .on("click", JobListMessage.ClickedAll())
        .children("Show all jobs");
    return (
      h.section
        .class(jobListClass.root, className)
        .attrs({
          tabindex: "-1",
          "data-brick": "job-list",
          "aria-label": label,
        })
        .onMount(FollowKeys())
        // All of it, because the button for the new jobs is above the rows.
        .on("pointerenter", ({ pointerType }) =>
          pointerType === "mouse" ? JobListMessage.EnteredPointer() : undefined,
        )
        .on("pointerleave", JobListMessage.LeftPointer())
        .on("focusout", ({ within }) =>
          within ? undefined : JobListMessage.LeftList(),
        )
        .children(
          canSearch
            ? h.div
                .key("find")
                .class(jobListClass.find)
                .children(
                  h.input
                    .key("search")
                    .class(jobListClass.search)
                    .attrs({
                      type: "search",
                      placeholder: "Find a job",
                      "aria-label": "Search the jobs",
                      "aria-keyshortcuts": SHORTCUTS.find.aria,
                      autocomplete: "off",
                      spellcheck: "false",
                    })
                    .value(search)
                    .onMount(FollowShortcut())
                    .on("input", ({ value }) =>
                      JobListMessage.TypedSearch({ search: value }),
                    )
                    .on(
                      "keydown",
                      ({ key }) =>
                        key === "Escape" &&
                        search !== "" &&
                        (!canOpen || open < 0)
                          ? JobListMessage.TypedSearch({ search: "" })
                          : undefined,
                      { preventDefault: true },
                    ),
                  Kbd(h, {
                    props: {
                      name: "/",
                      silent: true,
                      className: jobListClass.key,
                    },
                  }),
                )
            : null,
          states(h),
          h.div
            .key("note")
            .class(jobListClass.note)
            .children(
              fresh > 0
                ? Button(h, { variant: "ghost", size: "text" })
                    .key("new")
                    .on("click", JobListMessage.ClickedNew())
                    .children(`Show ${plural(fresh, "new job")}`)
                : model.held
                  ? "The order stays while you read"
                  : ORDER_TEXT(state),
              queue === null && reason === null
                ? null
                : h.span
                    .key("queue")
                    .class(jobListClass.queue)
                    .children(
                      h.span
                        .key("name")
                        .class(jobListClass.queueName)
                        .children(
                          `Only ${reason === null ? revealHidden(queue!) : reasonText({ reason })}`,
                        ),
                      canShowAll ? showAll("text") : null,
                    ),
            ),
          error && shown.length > 0
            ? h.p
                .key("stale")
                .class(jobListClass.stale)
                .attr("role", "alert")
                .children(
                  `Not up to date: ${revealHidden(error)} `,
                  retry(h, "text"),
                )
            : null,
          shown.length > 0
            ? h.ul.key("jobs").children(
                drawn.map((job, index) => {
                  const isOpen = index === open;
                  return h.li
                    .key(job.id)
                    .class(jobListClass.item, isOpen && jobListClass.opened)
                    .children(
                      rowOf(
                        h,
                        job,
                        now,
                        isOpen,
                        canOpen
                          ? JobListMessage.ClickedJob({ id: job.id })
                          : null,
                        JobListMessage.FocusedRow(),
                      ),
                      isOpen ? h.slots.detail : null,
                    );
                }),
              )
            : error
              ? Notice(h, {
                  alert: true,
                  title: "Could not load the jobs",
                  text: error,
                  action: [retry(h, "sm")],
                })
              : loading
                ? placeholder(h)
                : canShowAll || isNarrowed
                  ? Notice(h, {
                      title: "No job is here now",
                      action: canShowAll ? [showAll("sm")] : [],
                    })
                  : Notice(h, {
                      title: "No jobs yet",
                      text: "A job shows up here when it starts.",
                    }),
          shown.length > drawn.length
            ? h.div
                .key("more")
                .class(jobListClass.more)
                .children(
                  Button(h, { variant: "ghost" })
                    .on(
                      "click",
                      JobListMessage.ClickedMore({ drawn: drawn.length }),
                    )
                    .children(
                      `Show more of the ${formatCount(shown.length - drawn.length)} left`,
                    ),
                )
            : null,
        )
    );
  },
});
