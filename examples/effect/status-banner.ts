import { Schema } from "effect";
import { Html } from "effect/ui/html";
import {
  StatusBanner,
  StatusBannerProps,
} from "../../registry/effect/status-banner";
import { defineEffectExample, retryCode } from "./define";

export default defineEffectExample({
  View: Html.component({
    name: "Example",
    props: StatusBannerProps,
    model: Schema.Null,
    message: Schema.Never,
  }).make({
    init: () => null,
    update: ($) => $.model,
    view: (h) =>
      StatusBanner(h, {
        props: { ...h.props, canRetry: h.props.error !== undefined },
      }),
  }),
  code: retryCode("StatusBanner", "status-banner", {
    services: ["Service[]", "core/uptime"],
  }),
});
