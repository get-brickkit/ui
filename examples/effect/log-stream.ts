import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { LogLine } from "../../registry/effect/log-schema";
import { LogStream } from "../../registry/effect/log-stream";
import { LINES } from "../logs";
import { defineEffectExample } from "./define";

const Message = UiSchema.TaggedEnum({
  OpenedLine: { id: Schema.NullOr(Schema.String) },
});

const View = Html.component({
  name: "Example",
  props: Schema.Struct({
    lines: Schema.Array(LogLine),
    search: Schema.optional(Schema.String),
    firstOpen: Schema.optional(Schema.String),
    /** For the state that has a search which leaves nothing. */
    searched: Schema.optional(Schema.Boolean),
    resetKey: Schema.optional(Schema.String),
    loading: Schema.optional(Schema.Boolean),
    error: Schema.optional(Schema.String),
  }),
  model: Schema.Struct({ openId: Schema.NullOr(Schema.String) }),
  message: Message,
}).make({
  init: ($) => ({ openId: $.props.firstOpen ?? null }),
  update: { OpenedLine: ($, { id }) => $.evolve({ openId: id }) },
  view: (h, { openId }) => {
    const { firstOpen: _, searched, ...props } = h.props;
    return LogStream(h, {
      props: {
        ...props,
        allLines: LINES,
        openId,
        canOpen: true,
        canPick: true,
        canClearSearch: searched,
        canRetry: props.error !== undefined,
      },
      slots: {
        actions: h.a
          .class("text-xs text-muted-foreground underline underline-offset-4")
          .attr("href", "#trace")
          .children("Open the trace"),
      },
      onEmit: {
        RequestedOpen: ({ id }) => Message.OpenedLine({ id }),
        RequestedPick: () => undefined,
        RequestedClear: () => undefined,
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
import { LogStream } from "@/components/brick/log-stream";`,
    data: { lines: ["LogLine[]", "core/logs"] },
    body: (props) => {
      const [open = "", first = "null"] =
        /, firstOpen: ("[^"]*")/.exec(props) ?? [];
      return `const Message = UiSchema.TaggedEnum({
  OpenedLine: { id: Schema.NullOr(Schema.String) },
});

export const Example = Html.component({
  name: "Example",
  model: Schema.Struct({ openId: Schema.NullOr(Schema.String) }),
  message: Message,
}).make({
  init: () => ({ openId: ${first} }),
  update: { OpenedLine: ($, { id }) => $.evolve({ openId: id }) },
  view: (h, { openId }) =>
    LogStream(h, {
      props: { ${props.replace(open, "").replace("searched: true", "canClearSearch: true")}${/ error: /.test(props) ? ", canRetry: true" : ""}, openId, canOpen: true },
      onEmit: {
        RequestedOpen: ({ id }) => Message.OpenedLine({ id }),
        // Yours to answer, when \`canPick\`, \`canClearSearch\` or \`canRetry\` is set.
        RequestedPick: () => undefined,
        RequestedClear: () => undefined,
        RequestedRetry: () => undefined,
      },
    }),
});`;
    },
  },
});
