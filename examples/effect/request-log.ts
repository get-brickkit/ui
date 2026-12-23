import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { RequestLog } from "../../registry/effect/request-log";
import { ApiRequest, RequestSort } from "../../registry/effect/request-schema";
import { defineEffectExample } from "./define";

const Message = UiSchema.TaggedEnum({
  PickedSort: { sort: RequestSort },
  ChoseRequest: { id: Schema.String },
});

const View = Html.component({
  name: "Example",
  props: Schema.Struct({
    requests: Schema.Array(ApiRequest),
    total: Schema.optional(Schema.Number),
    /** For the state that has filters which leave nothing. */
    filtered: Schema.optional(Schema.Boolean),
    /** For a check: nobody can choose a request. */
    fixed: Schema.optional(Schema.Boolean),
    now: Schema.optional(Schema.Number),
    loading: Schema.optional(Schema.Boolean),
    error: Schema.optional(Schema.String),
  }),
  model: Schema.Struct({
    sort: RequestSort,
    selectedId: Schema.NullOr(Schema.String),
  }),
  message: Message,
}).make({
  init: () => ({ sort: "newest", selectedId: "req_6" }),
  update: {
    PickedSort: ($, { sort }) => $.evolve({ sort }),
    ChoseRequest: ($, { id }) => $.evolve({ selectedId: id }),
  },
  view: (h, model) => {
    const { filtered, fixed = false, ...props } = h.props;
    return RequestLog(h, {
      props: {
        ...props,
        ...model,
        selectedId: fixed ? null : model.selectedId,
        canSelect: !fixed,
        canClearFilters: filtered,
        canRetry: props.error !== undefined,
        className: "h-90",
      },
      onEmit: {
        RequestedSort: ({ sort }) => Message.PickedSort({ sort }),
        RequestedSelection: ({ id }) => Message.ChoseRequest({ id }),
        RequestedClear: () => undefined,
        RequestedRetry: () => undefined,
      },
    });
  },
});

export default defineEffectExample({
  View,
  code: {
    imports: `import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { RequestLog } from "@/components/brick/request-log";
import { RequestSort } from "@/components/brick/request-schema";`,
    data: { requests: ["ApiRequest[]", "core/requests"] },
    body: (props) => `const Message = UiSchema.TaggedEnum({
  PickedSort: { sort: RequestSort },
  ChoseRequest: { id: Schema.String },
});

export const Example = Html.component({
  name: "Example",
  model: Schema.Struct({
    sort: RequestSort,
    selectedId: Schema.NullOr(Schema.String),
  }),
  message: Message,
}).make({
  init: () => ({ sort: "newest", selectedId: null }),
  update: {
    PickedSort: ($, { sort }) => $.evolve({ sort }),
    ChoseRequest: ($, { id }) => $.evolve({ selectedId: id }),
  },
  view: (h, model) =>
    RequestLog(h, {
      props: { ${props.replace("filtered: true", "canClearFilters: true")}${/ error: /.test(props) ? ", canRetry: true" : ""}, canSelect: true, ...model },
      onEmit: {
        RequestedSort: ({ sort }) => Message.PickedSort({ sort }),
        RequestedSelection: ({ id }) => Message.ChoseRequest({ id }),
        // Yours to answer, when \`canClearFilters\` or \`canRetry\` is set.
        RequestedClear: () => undefined,
        RequestedRetry: () => undefined,
      },
    }),
});`,
  },
});
