import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { ApiResponse } from "../../registry/effect/api-schema";
import { ResponseViewer } from "../../registry/effect/response-viewer";
import { defineEffectExample, plainCode } from "./define";

const Message = UiSchema.TaggedEnum({
  ChangedMark: { field: Schema.NullOr(Schema.String) },
});

export default defineEffectExample({
  View: Html.component({
    name: "Example",
    props: Schema.Struct({
      response: Schema.NullOr(ApiResponse),
      pending: Schema.optional(Schema.Boolean),
      error: Schema.optional(Schema.String),
    }),
    model: Schema.Struct({ marked: Schema.NullOr(Schema.String) }),
    message: Message,
  }).make({
    init: () => ({ marked: null }),
    update: { ChangedMark: ($, { field }) => $.evolve({ marked: field }) },
    view: (h, { marked }) =>
      h.div.class("max-w-2xl").children(
        ResponseViewer(h, {
          props: { ...h.props, marked },
          onEmit: {
            RequestedMark: ({ field }) => Message.ChangedMark({ field }),
            RequestedRetry: () => undefined,
          },
        }),
      ),
  }),
  code: plainCode("ResponseViewer", "response-viewer", {
    response: ["ApiResponse", "core/api-response"],
  }),
});
