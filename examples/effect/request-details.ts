import { Schema } from "effect";
import { Html } from "effect/ui/html";
import {
  RequestDetails,
  RequestDetailsProps,
} from "../../registry/effect/request-details";
import { defineEffectExample, plainCode } from "./define";

export default defineEffectExample({
  View: Html.component({
    name: "Example",
    props: RequestDetailsProps,
    model: Schema.Null,
    message: Schema.Never,
  }).make({
    init: () => null,
    update: ($) => $.model,
    view: (h) =>
      h.div.class("max-w-120").children(RequestDetails(h, { props: h.props })),
  }),
  code: plainCode("RequestDetails", "request-details", {
    request: ["ApiRequest", "core/requests"],
    logs: ["RequestLogLine[]", "core/requests"],
  }),
});
