import { Schema } from "effect";
import { Html } from "effect/ui/html";
import {
  IncidentTimeline,
  IncidentTimelineProps,
} from "../../registry/effect/incident-timeline";
import { defineEffectExample, retryCode } from "./define";

export default defineEffectExample({
  View: Html.component({
    name: "Example",
    props: IncidentTimelineProps,
    model: Schema.Null,
    message: Schema.Never,
  }).make({
    init: () => null,
    update: ($) => $.model,
    view: (h) =>
      h.div.class("max-w-md").children(
        IncidentTimeline(h, {
          props: { ...h.props, canRetry: h.props.error !== undefined },
        }),
      ),
  }),
  code: retryCode("IncidentTimeline", "incident-timeline", {
    incidents: ["Incident[]", "core/uptime"],
  }),
});
