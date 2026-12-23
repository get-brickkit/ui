import { Schema } from "effect";
import { Html } from "effect/ui/html";
import {
  ResponseChart,
  ResponseChartProps,
} from "../../registry/effect/response-chart";
import { defineEffectExample, retryCode } from "./define";

export default defineEffectExample({
  View: Html.component({
    name: "Example",
    props: ResponseChartProps,
    model: Schema.Null,
    message: Schema.Never,
  }).make({
    init: () => null,
    update: ($) => $.model,
    view: (h) =>
      ResponseChart(h, {
        props: { ...h.props, canRetry: h.props.error !== undefined },
      }),
  }),
  code: retryCode("ResponseChart", "response-chart", {
    points: ["ResponsePoint[]", "core/uptime"],
  }),
});
