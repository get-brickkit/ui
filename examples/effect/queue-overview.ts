import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { JobQueue } from "../../registry/effect/job-schema";
import { QueueOverview } from "../../registry/effect/queue-overview";
import { defineEffectExample } from "./define";

const Message = UiSchema.TaggedEnum({
  ChoseQueue: { name: Schema.NullOr(Schema.String) },
});

const View = Html.component({
  name: "Example",
  props: Schema.Struct({
    queues: Schema.Array(JobQueue),
    now: Schema.optional(Schema.Number),
    asked: Schema.optional(Schema.Array(Schema.String)),
    disabled: Schema.optional(Schema.Boolean),
    loading: Schema.optional(Schema.Boolean),
    error: Schema.optional(Schema.String),
  }),
  model: Schema.Struct({ chosen: Schema.NullOr(Schema.String) }),
  message: Message,
}).make({
  init: () => ({ chosen: null }),
  update: { ChoseQueue: ($, { name }) => $.evolve({ chosen: name }) },
  view: (h, { chosen }) =>
    QueueOverview(h, {
      props: {
        ...h.props,
        historyLabel: "Waiting, the last 5 minutes",
        chosen,
        canChoose: true,
        canPause: true,
        canRetry: h.props.error !== undefined,
      },
      onEmit: {
        RequestedQueue: ({ name }) => Message.ChoseQueue({ name }),
        RequestedPause: () => undefined,
        RequestedRetry: () => undefined,
      },
    }),
});

export default defineEffectExample({
  View,
  code: {
    imports: `import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { QueueOverview } from "@/components/brick/queue-overview";`,
    data: { queues: ["JobQueue[]", "core/jobs"] },
    body: (props) => `const Message = UiSchema.TaggedEnum({
  ChoseQueue: { name: Schema.NullOr(Schema.String) },
});

export const Example = Html.component({
  name: "Example",
  model: Schema.Struct({ chosen: Schema.NullOr(Schema.String) }),
  message: Message,
}).make({
  init: () => ({ chosen: null }),
  update: { ChoseQueue: ($, { name }) => $.evolve({ chosen: name }) },
  view: (h, { chosen }) =>
    QueueOverview(h, {
      props: { ${props}${/(^|, )error: /.test(props) ? ", canRetry: true" : ""}, chosen, canChoose: true, canPause: true },
      onEmit: {
        RequestedQueue: ({ name }) => Message.ChoseQueue({ name }),
        // Yours to answer. Until then, its name goes in \`asked\`.
        RequestedPause: () => undefined,
        RequestedRetry: () => undefined,
      },
    }),
});`,
  },
});
