import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { ServiceList } from "../../registry/effect/service-list";
import { Service } from "../../registry/effect/uptime-schema";
import { defineEffectExample } from "./define";

const Message = UiSchema.TaggedEnum({
  OpenedService: { id: Schema.NullOr(Schema.String) },
});

const View = Html.component({
  name: "Example",
  props: Schema.Struct({
    services: Schema.Array(Service),
    firstOpen: Schema.optional(Schema.String),
    now: Schema.optional(Schema.Number),
    loading: Schema.optional(Schema.Boolean),
    error: Schema.optional(Schema.String),
  }),
  model: Schema.Struct({ openId: Schema.NullOr(Schema.String) }),
  message: Message,
}).make({
  init: ($) => ({ openId: $.props.firstOpen ?? null }),
  update: { OpenedService: ($, { id }) => $.evolve({ openId: id }) },
  view: (h, { openId }) => {
    const { firstOpen: _, ...props } = h.props;
    return ServiceList(h, {
      props: {
        ...props,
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
        RequestedOpen: ({ id }) => Message.OpenedService({ id }),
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
import { ServiceList } from "@/components/brick/service-list";`,
    data: { services: ["Service[]", "core/uptime"] },
    body: (props) => {
      const [open = "", first = "null"] =
        /, firstOpen: ("[^"]*")/.exec(props) ?? [];
      return `const Message = UiSchema.TaggedEnum({
  OpenedService: { id: Schema.NullOr(Schema.String) },
});

export const Example = Html.component({
  name: "Example",
  model: Schema.Struct({ openId: Schema.NullOr(Schema.String) }),
  message: Message,
}).make({
  init: () => ({ openId: ${first} }),
  update: { OpenedService: ($, { id }) => $.evolve({ openId: id }) },
  view: (h, { openId }) =>
    ServiceList(h, {
      props: { ${props.replace(open, "")}${/ error: /.test(props) ? ", canRetry: true" : ""}, openId, canOpen: true },
      slots: { detail: [h.p("More about it")] },
      onEmit: {
        RequestedOpen: ({ id }) => Message.OpenedService({ id }),
        // Yours to answer, when \`canRetry\` is set.
        RequestedRetry: () => undefined,
      },
    }),
});`;
    },
  },
});
