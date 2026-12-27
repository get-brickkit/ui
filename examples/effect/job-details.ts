import { Schema } from "effect";
import { Html } from "effect/ui/html";
import { JobDetails } from "../../registry/effect/job-details";
import { Job, JobAction } from "../../registry/effect/job-schema";
import { defineEffectExample } from "./define";

const View = Html.component({
  name: "Example",
  props: Schema.Struct({
    job: Schema.NullOr(Job),
    ahead: Schema.optional(Schema.Number),
    asked: Schema.optional(JobAction),
    now: Schema.optional(Schema.Number),
    error: Schema.optional(Schema.String),
  }),
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) =>
    JobDetails(h, {
      props: {
        ...h.props,
        canAct: true,
        canRetry: h.props.error !== undefined,
      },
      onEmit: {
        RequestedAction: () => undefined,
        RequestedRetry: () => undefined,
      },
    }),
});

export default defineEffectExample({
  View,
  code: {
    imports: `import { Schema } from "effect";
import { Html } from "effect/ui/html";
import { JobDetails } from "@/components/brick/job-details";`,
    data: { job: ["Job", "core/jobs"] },
    body: (props) => `export const Example = Html.component({
  name: "Example",
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => JobDetails(h, {
    props: { ${props}${/(^|, )error: /.test(props) ? ", canRetry: true" : ""}, canAct: true },
    // Send a message of yours for each of them.
    onEmit: { RequestedAction: () => undefined, RequestedRetry: () => undefined },
  }),
});`,
  },
});
