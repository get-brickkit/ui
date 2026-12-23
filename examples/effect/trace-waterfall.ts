import { Schema } from "effect";
import { Html } from "effect/ui/html";
import {
  TraceWaterfall,
  TraceWaterfallProps,
} from "../../registry/effect/trace-waterfall";
import { defineEffectExample, plainCode } from "./define";

export default defineEffectExample({
  View: Html.component({
    name: "Example",
    props: TraceWaterfallProps,
    model: Schema.Null,
    message: Schema.Never,
  }).make({
    init: () => null,
    update: ($) => $.model,
    view: (h) => TraceWaterfall(h, { props: h.props }),
  }),
  code: plainCode("TraceWaterfall", "trace-waterfall", {
    spans: ["TraceSpan[]", "core/spans"],
  }),
});
