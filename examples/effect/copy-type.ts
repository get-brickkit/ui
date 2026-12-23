import { Schema } from "effect";
import { Html } from "effect/ui/html";
import { CopyType, CopyTypeProps } from "../../registry/effect/copy-type";
import { OPENAPI, TYPES } from "../api";
import { defineEffectExample, plainCode } from "./define";

export default defineEffectExample({
  View: Html.component({
    name: "Example",
    props: CopyTypeProps,
    model: Schema.Null,
    message: Schema.Never,
  }).make({
    init: () => null,
    update: ($) => $.model,
    view: (h) => h.div.class("p-1").children(CopyType(h, { props: h.props })),
  }),
  code: plainCode(
    "CopyType",
    "copy-type",
    { schema: TYPES },
    () => `import { readOperation } from "@/components/brick/core/api";
import { readSchema } from "@/components/brick/core/api";
import { inputTypes } from "@/components/brick/core/api-types";
${OPENAPI}`,
  ),
});
