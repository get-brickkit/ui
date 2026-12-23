import { Schema } from "effect";
import { Html } from "effect/ui/html";
import { MetricCard, MetricCardProps } from "../../registry/effect/metric-card";
import { defineEffectExample, plainCode } from "./define";

export default defineEffectExample({
  View: Html.component({
    name: "Example",
    props: MetricCardProps,
    model: Schema.Null,
    message: Schema.Never,
  }).make({
    init: () => null,
    update: ($) => $.model,
    view: (h) =>
      h.div.class("max-w-90").children(MetricCard(h, { props: h.props })),
  }),
  code: plainCode("MetricCard", "metric-card"),
});
