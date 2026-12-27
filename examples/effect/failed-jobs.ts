import { Schema } from "effect";
import { Html } from "effect/ui/html";
import { FailedJobs } from "../../registry/effect/failed-jobs";
import { FailedGroup } from "../../registry/effect/job-schema";
import { defineEffectExample } from "./define";

const View = Html.component({
  name: "Example",
  props: Schema.Struct({
    groups: Schema.Array(FailedGroup),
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
    FailedJobs(h, {
      props: {
        ...h.props,
        canRunAgain: true,
        canLook: true,
        canRetry: h.props.error !== undefined,
      },
      onEmit: {
        RequestedRun: () => undefined,
        RequestedLook: () => undefined,
        RequestedRetry: () => undefined,
      },
    }),
});

export default defineEffectExample({
  View,
  code: {
    imports: `import { Schema } from "effect";
import { Html } from "effect/ui/html";
import { FailedJobs } from "@/components/brick/failed-jobs";`,
    data: { groups: ["FailedGroup[]", "core/jobs"] },
    body: (props) => `export const Example = Html.component({
  name: "Example",
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => FailedJobs(h, {
    props: { ${props}${/(^|, )error: /.test(props) ? ", canRetry: true" : ""}, canRunAgain: true, canLook: true },
    // Send a message of yours for each of them.
    onEmit: { RequestedRun: () => undefined, RequestedLook: () => undefined, RequestedRetry: () => undefined },
  }),
});`,
  },
});
