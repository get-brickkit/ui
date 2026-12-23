import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { TrafficBucket } from "../../registry/effect/request-schema";
import { ChosenWindow } from "../../registry/effect/window-schema";
import { TrafficChart } from "../../registry/effect/traffic-chart";
import { defineEffectExample } from "./define";

const Message = UiSchema.TaggedEnum({
  ChangedWindow: { window: Schema.NullOr(ChosenWindow) },
});

const View = Html.component({
  name: "Example",
  props: Schema.Struct({
    buckets: Schema.Array(TrafficBucket),
    bucketMs: Schema.Number,
    live: Schema.optional(Schema.Boolean),
    firstWindow: Schema.optional(ChosenWindow),
    loading: Schema.optional(Schema.Boolean),
    error: Schema.optional(Schema.String),
  }),
  model: Schema.Struct({ window: Schema.NullOr(ChosenWindow) }),
  message: Message,
}).make({
  init: ($) => ({ window: $.props.firstWindow ?? null }),
  update: { ChangedWindow: ($, { window }) => $.evolve({ window }) },
  view: (h, { window }) => {
    const { firstWindow: _, ...props } = h.props;
    return TrafficChart(h, {
      props: { ...props, window, canChoose: true },
      onEmit: {
        RequestedWindow: (event) =>
          Message.ChangedWindow({ window: event.window }),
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
import { ChosenWindow } from "@/components/brick/window-schema";
import { TrafficChart } from "@/components/brick/traffic-chart";`,
    data: { buckets: ["TrafficBucket[]", "core/requests"] },
    body: (props) => {
      const [field = "", first = "null"] =
        /, firstWindow: (\{.*?\})/.exec(props) ?? [];
      return `const Message = UiSchema.TaggedEnum({
  ChangedWindow: { window: Schema.NullOr(ChosenWindow) },
});

export const Example = Html.component({
  name: "Example",
  model: Schema.Struct({ window: Schema.NullOr(ChosenWindow) }),
  message: Message,
}).make({
  init: () => ({ window: ${first} }),
  update: { ChangedWindow: ($, { window }) => $.evolve({ window }) },
  view: (h, { window }) =>
    TrafficChart(h, {
      props: { ${props.replace(field, "")}, window, canChoose: true },
      onEmit: {
        RequestedWindow: (event) =>
          Message.ChangedWindow({ window: event.window }),
        RequestedRetry: () => undefined,
      },
    }),
});`;
    },
  },
});
