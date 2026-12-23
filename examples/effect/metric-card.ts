import { Schema } from "effect";
import { Html } from "effect/ui/html";
import { MetricCard, MetricCardProps } from "../../registry/effect/metric-card";
import { defineEffectExample } from "./define";

const View = Html.component({
  name: "Example",
  props: MetricCardProps,
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) =>
    h.div.class("max-w-90").children(MetricCard(h, { props: h.props })),
});

export default defineEffectExample({
  View,
  code: {
    imports: `import { Schema } from "effect";
import { Html } from "effect/ui/html";
import { MetricCard } from "@/components/brick/metric-card";`,
    data: {},
    body: (props) => `export const Example = Html.component({
  name: "Example",
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => MetricCard(h, { props: { ${props} } }),
});`,
  },
});
