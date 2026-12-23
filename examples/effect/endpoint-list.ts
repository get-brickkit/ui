import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { ApiGroup } from "../../registry/effect/api-schema";
import { EndpointList } from "../../registry/effect/endpoint-list";
import { MAKES, OPENAPI } from "../api";
import { defineEffectExample } from "./define";

const Message = UiSchema.TaggedEnum({ ChoseEndpoint: { id: Schema.String } });

const View = Html.component({
  name: "Example",
  props: Schema.Struct({
    groups: Schema.Array(ApiGroup),
    first: Schema.optional(Schema.String),
    loading: Schema.optional(Schema.Boolean),
    error: Schema.optional(Schema.String),
  }),
  model: Schema.Struct({ selectedId: Schema.NullOr(Schema.String) }),
  message: Message,
}).make({
  init: ($) => ({ selectedId: $.props.first ?? null }),
  update: { ChoseEndpoint: ($, { id }) => $.evolve({ selectedId: id }) },
  view: (h, { selectedId }) => {
    const { first: _, ...props } = h.props;
    return h.div.class("max-w-80").children(
      EndpointList(h, {
        props: { ...props, selectedId },
        onEmit: {
          RequestedSelection: ({ id }) => Message.ChoseEndpoint({ id }),
          RequestedRetry: () => undefined,
        },
      }),
    );
  },
});

export default defineEffectExample({
  View,
  code: {
    imports: `import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { readEndpoints } from "@/components/brick/core/api";
import { EndpointList } from "@/components/brick/endpoint-list";
${OPENAPI}`,
    data: { groups: MAKES.groups },
    body: (props) => {
      const [given = "", first = "null"] = /, first: (".*?")/.exec(props) ?? [];
      return `const Message = UiSchema.TaggedEnum({ ChoseEndpoint: { id: Schema.String } });

export const Example = Html.component({
  name: "Example",
  model: Schema.Struct({ selectedId: Schema.NullOr(Schema.String) }),
  message: Message,
}).make({
  init: () => ({ selectedId: ${first} }),
  update: { ChoseEndpoint: ($, { id }) => $.evolve({ selectedId: id }) },
  view: (h, { selectedId }) =>
    EndpointList(h, {
      props: { ${props.replace(given, "")}, selectedId },
      onEmit: {
        RequestedSelection: ({ id }) => Message.ChoseEndpoint({ id }),
        RequestedRetry: () => undefined,
      },
    }),
});`;
    },
  },
});
