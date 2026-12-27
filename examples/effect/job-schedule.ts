import { Schema } from "effect";
import { Html } from "effect/ui/html";
import { JobSchedule } from "../../registry/effect/job-schedule";
import { Schedule } from "../../registry/effect/job-schema";
import { defineEffectExample } from "./define";

const View = Html.component({
  name: "Example",
  props: Schema.Struct({
    schedules: Schema.Array(Schedule),
    asked: Schema.optional(Schema.Array(Schema.String)),
    loading: Schema.optional(Schema.Boolean),
    now: Schema.optional(Schema.Number),
    error: Schema.optional(Schema.String),
  }),
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) =>
    JobSchedule(h, {
      props: {
        ...h.props,
        canRun: true,
        canRetry: h.props.error !== undefined,
      },
      onEmit: {
        RequestedRun: () => undefined,
        RequestedRetry: () => undefined,
      },
    }),
});

export default defineEffectExample({
  View,
  code: {
    imports: `import { Schema } from "effect";
import { Html } from "effect/ui/html";
import { JobSchedule } from "@/components/brick/job-schedule";`,
    data: { schedules: ["Schedule[]", "core/jobs"] },
    body: (props) => `export const Example = Html.component({
  name: "Example",
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => JobSchedule(h, {
    props: { ${props}${/(^|, )error: /.test(props) ? ", canRetry: true" : ""}, canRun: true },
    // Send a message of yours for each of them.
    onEmit: { RequestedRun: () => undefined, RequestedRetry: () => undefined },
  }),
});`,
  },
});
