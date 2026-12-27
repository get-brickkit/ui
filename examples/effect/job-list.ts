import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { findJobs } from "../../registry/core/jobs";
import { JobList } from "../../registry/effect/job-list";
import { Job, JobState } from "../../registry/effect/job-schema";
import { defineEffectExample } from "./define";

const Message = UiSchema.TaggedEnum({
  OpenedJob: { id: Schema.NullOr(Schema.String) },
  ChoseState: { state: Schema.NullOr(JobState) },
  UpdatedSearch: { search: Schema.String },
  ShowedAll: {},
});

const View = Html.component({
  name: "Example",
  props: Schema.Struct({
    jobs: Schema.Array(Job),
    firstOpen: Schema.optional(Schema.String),
    firstState: Schema.optional(JobState),
    now: Schema.optional(Schema.Number),
    loading: Schema.optional(Schema.Boolean),
    error: Schema.optional(Schema.String),
  }),
  model: Schema.Struct({
    openId: Schema.NullOr(Schema.String),
    state: Schema.NullOr(JobState),
    search: Schema.String,
  }),
  message: Message,
}).make({
  init: ($) => ({
    openId: $.props.firstOpen ?? null,
    state: $.props.firstState ?? null,
    search: "",
  }),
  update: {
    OpenedJob: ($, { id }) => $.evolve({ openId: id }),
    ChoseState: ($, { state }) => $.set({ ...$.model, state }),
    UpdatedSearch: ($, { search }) => $.evolve({ search }),
    ShowedAll: ($) => $.set({ ...$.model, state: null, search: "" }),
  },
  view: (h, { openId, state, search }) => {
    const { firstOpen: _, firstState: __, jobs, ...props } = h.props;
    return JobList(h, {
      props: {
        ...props,
        jobs: search ? findJobs(jobs, search, null) : jobs,
        state,
        canFilter: true,
        search,
        canSearch: true,
        canShowAll: search !== "" || state !== null,
        openId,
        canOpen: true,
        canRetry: props.error !== undefined,
      },
      slots: {
        detail: h.p
          .class("px-4 pt-1 pb-6 text-sm text-muted-foreground @3xl:px-8")
          .children("What you put here opens in its place."),
      },
      onEmit: {
        RequestedOpen: ({ id }) => Message.OpenedJob({ id }),
        RequestedState: (event) => Message.ChoseState({ state: event.state }),
        RequestedSearch: (event) =>
          Message.UpdatedSearch({ search: event.search }),
        RequestedAll: () => Message.ShowedAll(),
        RequestedRetry: () => undefined,
      },
    });
  },
});

export default defineEffectExample({
  View,
  code: {
    imports: `import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { findJobs } from "@/components/brick/core/jobs";
import { JobList } from "@/components/brick/job-list";
import { JobState } from "@/components/brick/job-schema";`,
    data: { jobs: ["Job[]", "core/jobs"] },
    body: (props) => {
      const [open = "", id = "null"] =
        /, firstOpen: ("[^"]*")/.exec(props) ?? [];
      const [chosen = "", first = "null"] =
        /, firstState: ("[^"]*")/.exec(props) ?? [];
      const rest = props
        .replace(open, "")
        .replace(chosen, "")
        .replace(/^jobs\b(: jobs)?/, "jobs: findJobs(jobs, search, null)");
      return `const Message = UiSchema.TaggedEnum({
  OpenedJob: { id: Schema.NullOr(Schema.String) },
  ChoseState: { state: Schema.NullOr(JobState) },
  UpdatedSearch: { search: Schema.String },
  ShowedAll: {},
});

export const Example = Html.component({
  name: "Example",
  model: Schema.Struct({
    openId: Schema.NullOr(Schema.String),
    state: Schema.NullOr(JobState),
    search: Schema.String,
  }),
  message: Message,
}).make({
  init: () => ({ openId: ${id}, state: ${first}, search: "" }),
  update: {
    OpenedJob: ($, { id }) => $.evolve({ openId: id }),
    ChoseState: ($, { state }) => $.set({ ...$.model, state }),
    UpdatedSearch: ($, { search }) => $.evolve({ search }),
    ShowedAll: ($) => $.set({ ...$.model, state: null, search: "" }),
  },
  view: (h, { openId, state, search }) =>
    JobList(h, {
      props: { ${rest}${/(^|, )error: /.test(props) ? ", canRetry: true" : ""}, state, canFilter: true, search, canSearch: true, canShowAll: search !== "" || state !== null, openId, canOpen: true },
      slots: { detail: [h.p("More about it")] },
      onEmit: {
        RequestedOpen: ({ id }) => Message.OpenedJob({ id }),
        RequestedState: (event) => Message.ChoseState({ state: event.state }),
        RequestedSearch: (event) => Message.UpdatedSearch({ search: event.search }),
        RequestedAll: () => Message.ShowedAll(),
        // Yours to answer, when \`canRetry\` is set.
        RequestedRetry: () => undefined,
      },
    }),
});`;
    },
  },
});
