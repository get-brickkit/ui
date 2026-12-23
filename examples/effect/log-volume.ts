import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { LogBucket, LogLevel } from "../../registry/effect/log-schema";
import { LogVolume } from "../../registry/effect/log-volume";
import { ChosenWindow } from "../../registry/effect/window-schema";
import { defineEffectExample } from "./define";

const Message = UiSchema.TaggedEnum({
  ChangedLevels: { hidden: Schema.Array(LogLevel) },
  ChangedWindow: { window: Schema.NullOr(ChosenWindow) },
});

const View = Html.component({
  name: "Example",
  props: Schema.Struct({
    buckets: Schema.Array(LogBucket),
    bucketMs: Schema.Number,
    live: Schema.optional(Schema.Boolean),
    firstHidden: Schema.optional(Schema.Array(LogLevel)),
    firstWindow: Schema.optional(ChosenWindow),
    loading: Schema.optional(Schema.Boolean),
    error: Schema.optional(Schema.String),
  }),
  model: Schema.Struct({
    hidden: Schema.Array(LogLevel),
    window: Schema.NullOr(ChosenWindow),
  }),
  message: Message,
}).make({
  init: ($) => ({
    hidden: $.props.firstHidden ?? ["debug"],
    window: $.props.firstWindow ?? null,
  }),
  update: {
    ChangedLevels: ($, { hidden }) => $.set({ ...$.model, hidden }),
    ChangedWindow: ($, { window }) => $.set({ ...$.model, window }),
  },
  view: (h, model) => {
    const { firstHidden: _, firstWindow: __, ...props } = h.props;
    return LogVolume(h, {
      props: {
        ...props,
        ...model,
        canHide: true,
        canChoose: true,
        canRetry: props.error !== undefined,
      },
      onEmit: {
        RequestedHidden: ({ hidden }) => Message.ChangedLevels({ hidden }),
        RequestedWindow: ({ window }) => Message.ChangedWindow({ window }),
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
import { LogLevel } from "@/components/brick/log-schema";
import { LogVolume } from "@/components/brick/log-volume";
import { ChosenWindow } from "@/components/brick/window-schema";`,
    data: { buckets: ["LogBucket[]", "core/logs"] },
    body: (props) => {
      const [levels = "", hidden = '["debug"]'] =
        /, firstHidden: (\[.*?\])/.exec(props) ?? [];
      const [field = "", first = "null"] =
        /, firstWindow: (\{.*?\})/.exec(props) ?? [];
      return `const Message = UiSchema.TaggedEnum({
  ChangedLevels: { hidden: Schema.Array(LogLevel) },
  ChangedWindow: { window: Schema.NullOr(ChosenWindow) },
});

export const Example = Html.component({
  name: "Example",
  model: Schema.Struct({
    hidden: Schema.Array(LogLevel),
    window: Schema.NullOr(ChosenWindow),
  }),
  message: Message,
}).make({
  init: () => ({ hidden: ${hidden}, window: ${first} }),
  update: {
    ChangedLevels: ($, { hidden }) => $.set({ ...$.model, hidden }),
    ChangedWindow: ($, { window }) => $.set({ ...$.model, window }),
  },
  view: (h, model) =>
    LogVolume(h, {
      props: { ${props.replace(levels, "").replace(field, "")}${/ error: /.test(props) ? ", canRetry: true" : ""}, ...model, canHide: true, canChoose: true },
      onEmit: {
        RequestedHidden: ({ hidden }) => Message.ChangedLevels({ hidden }),
        RequestedWindow: ({ window }) => Message.ChangedWindow({ window }),
        // Yours to answer, when \`canRetry\` is set.
        RequestedRetry: () => undefined,
      },
    }),
});`;
    },
  },
});
