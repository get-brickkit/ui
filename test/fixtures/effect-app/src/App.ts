import { Schema } from "effect";
import { Html } from "effect/ui/html";
import { MetricCard } from "@/components/brick/metric-card";

export const App = Html.component({
  name: "App",
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => MetricCard(h, { props: { label: "Requests", value: 12 } }),
});
