import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  ApiCall,
  ApiOperation,
  SampleLanguage,
} from "../../registry/effect/api-schema";
import { CodeSamples } from "../../registry/effect/code-samples";
import { MAKES, OPENAPI } from "../api";
import { defineEffectExample, plainCode } from "./define";

const Message = UiSchema.TaggedEnum({
  ChangedMark: { field: Schema.NullOr(Schema.String) },
});

export default defineEffectExample({
  View: Html.component({
    name: "Example",
    props: Schema.Struct({
      operation: ApiOperation,
      call: ApiCall,
      defaultLanguage: Schema.optional(SampleLanguage),
      languages: Schema.optional(Schema.Array(SampleLanguage)),
    }),
    model: Schema.Struct({ marked: Schema.NullOr(Schema.String) }),
    message: Message,
  }).make({
    init: () => ({ marked: null }),
    update: { ChangedMark: ($, { field }) => $.evolve({ marked: field }) },
    view: (h, { marked }) =>
      h.div.class("max-w-2xl").children(
        CodeSamples(h, {
          props: { ...h.props, marked },
          onEmit: {
            RequestedMark: ({ field }) => Message.ChangedMark({ field }),
          },
        }),
      ),
  }),
  code: plainCode(
    "CodeSamples",
    "code-samples",
    { operation: MAKES.operation, call: MAKES.call },
    () => `import { readOperation } from "@/components/brick/core/api";
import { readDraft, startDraft } from "@/components/brick/core/api-draft";
${OPENAPI}`,
  ),
});
