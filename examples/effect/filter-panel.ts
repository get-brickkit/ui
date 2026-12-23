import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { filterGroups, NO_FILTERS } from "../../registry/core/requests";
import { FilterPanel } from "../../registry/effect/filter-panel";
import {
  FilterGroup,
  RequestFilters,
} from "../../registry/effect/request-schema";
import { REQUESTS } from "../requests";
import { defineEffectExample } from "./define";

const Message = UiSchema.TaggedEnum({
  ChangedFilters: { filters: RequestFilters },
});

const View = Html.component({
  name: "Example",
  props: Schema.Struct({
    groups: Schema.Array(FilterGroup),
    first: Schema.optional(RequestFilters),
    loading: Schema.optional(Schema.Boolean),
    error: Schema.optional(Schema.String),
  }),
  model: Schema.Struct({ filters: RequestFilters, changed: Schema.Boolean }),
  message: Message,
}).make({
  init: ($) => ({ filters: $.props.first ?? NO_FILTERS, changed: false }),
  update: { ChangedFilters: (_, { filters }) => ({ filters, changed: true }) },
  view: (h, { filters, changed }) => {
    const { groups, first: _, ...props } = h.props;
    return h.div.class("max-w-90").children(
      FilterPanel(h, {
        props: {
          ...props,
          // The preview counts again, as a real screen does.
          groups:
            groups.length === 3 && changed
              ? filterGroups(REQUESTS, filters)
              : groups,
          filters,
        },
        onEmit: {
          RequestedFilters: (event) =>
            Message.ChangedFilters({ filters: event.filters }),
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
import { NO_FILTERS } from "@/components/brick/core/requests";
import { FilterPanel } from "@/components/brick/filter-panel";
import { RequestFilters } from "@/components/brick/request-schema";`,
    data: { groups: ["FilterGroup[]", "core/requests"] },
    body: (props) => {
      const [first = ""] = /, first: \{.*?\}$/.exec(props) ?? [];
      return `const Message = UiSchema.TaggedEnum({
  ChangedFilters: { filters: RequestFilters },
});

export const Example = Html.component({
  name: "Example",
  model: Schema.Struct({ filters: RequestFilters }),
  message: Message,
}).make({
  init: () => ({ filters: ${first ? '{ ...NO_FILTERS, outcome: ["server"] }' : "NO_FILTERS"} }),
  update: { ChangedFilters: ($, { filters }) => $.evolve({ filters }) },
  view: (h, { filters }) =>
    FilterPanel(h, {
      props: { ${props.replace(first, "")}, filters },
      onEmit: {
        RequestedFilters: (event) =>
          Message.ChangedFilters({ filters: event.filters }),
        RequestedRetry: () => undefined,
      },
    }),
});`;
    },
  },
});
