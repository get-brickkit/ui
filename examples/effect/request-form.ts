import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { ApiOperation, RequestDraft } from "../../registry/effect/api-schema";
import { RequestForm } from "../../registry/effect/request-form";
import { MAKES, OPENAPI } from "../api";
import { defineEffectExample } from "./define";

const Message = UiSchema.TaggedEnum({
  ChangedDraft: { draft: RequestDraft },
  ChangedMark: { field: Schema.NullOr(Schema.String) },
});

const View = Html.component({
  name: "Example",
  props: Schema.Struct({
    operation: ApiOperation,
    first: RequestDraft,
    sending: Schema.optional(Schema.Boolean),
  }),
  model: Schema.Struct({
    draft: RequestDraft,
    marked: Schema.NullOr(Schema.String),
  }),
  message: Message,
  restore: false,
}).make({
  init: ($) => ({ draft: $.props.first, marked: null }),
  update: {
    ChangedDraft: ($, { draft }) => $.set({ ...$.model, draft }),
    ChangedMark: ($, { field }) => $.evolve({ marked: field }),
  },
  view: (h, { draft, marked }) => {
    const { first: _, ...props } = h.props;
    return h.div.class("max-w-3xl").children(
      RequestForm(h, {
        props: { ...props, draft, marked },
        onEmit: {
          RequestedDraft: (event) =>
            Message.ChangedDraft({ draft: event.draft }),
          RequestedSend: () => undefined,
          RequestedMark: ({ field }) => Message.ChangedMark({ field }),
        },
      }),
    );
  },
});

export default defineEffectExample({
  View,
  code: {
    imports: `import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { ApiCall, RequestDraft } from "@/components/brick/api-schema";
import { readOperation } from "@/components/brick/core/api";
import { startDraft } from "@/components/brick/core/api-draft";
import { RequestForm } from "@/components/brick/request-form";
${OPENAPI}`,
    data: { operation: MAKES.operation },
    body: (props) => {
      const rest = props.replace(/, first: \{.*\}/, "");
      return `const Message = UiSchema.TaggedEnum({
  ChangedDraft: { draft: RequestDraft },
  SentRequest: { call: ApiCall },
});

export const Example = Html.component({
  name: "Example",
  model: Schema.Struct({ draft: RequestDraft }),
  message: Message,
}).make({
  init: () => ({ draft: startDraft(operation) }),
  update: {
    ChangedDraft: ($, { draft }) => $.set({ draft }),
    // Run a Command here that sends it.
    SentRequest: ($) => $.model,
  },
  view: (h, { draft }) =>
    RequestForm(h, {
      props: { ${rest}, draft },
      onEmit: {
        RequestedDraft: (event) => Message.ChangedDraft({ draft: event.draft }),
        RequestedSend: ({ call }) => Message.SentRequest({ call }),
        RequestedMark: () => undefined,
      },
    }),
});`;
    },
  },
});
