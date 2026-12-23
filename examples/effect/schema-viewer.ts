import { Schema } from "effect";
import { Html } from "effect/ui/html";
import {
  SchemaViewer,
  SchemaViewerProps,
} from "../../registry/effect/schema-viewer";
import { MAKES, OPENAPI } from "../api";
import { defineEffectExample, plainCode } from "./define";

export default defineEffectExample({
  View: Html.component({
    name: "Example",
    props: SchemaViewerProps,
    model: Schema.Null,
    message: Schema.Never,
  }).make({
    init: () => null,
    update: ($) => $.model,
    view: (h) =>
      h.div.class("max-w-2xl").children(SchemaViewer(h, { props: h.props })),
  }),
  code: plainCode(
    "SchemaViewer",
    "schema-viewer",
    { schema: MAKES.schema },
    (props) =>
      /\bschema\b(?!:)/.test(props)
        ? `import { readSchema } from "@/components/brick/core/api";
${OPENAPI}`
        : "",
  ),
});
