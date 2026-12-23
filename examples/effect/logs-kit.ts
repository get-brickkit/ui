import { Schema } from "effect";
import { Html } from "effect/ui/html";
import { LogsScreen, LogsScreenProps } from "../../registry/effect/logs-screen";
import { defineEffectExample, plainCode } from "./define";

export default defineEffectExample({
  View: Html.component({
    name: "Example",
    props: LogsScreenProps,
    model: Schema.Null,
    message: Schema.Never,
  }).make({
    init: () => null,
    update: ($) => $.model,
    view: (h) =>
      // On this site a trace is on the screen of the Requests kit.
      LogsScreen(h, { props: { traceUrl: "/kits/requests", ...h.props } }),
  }),
  code: plainCode("LogsScreen", "logs-screen"),
});
