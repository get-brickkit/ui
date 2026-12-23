import { Effect, Schema, Stream } from "effect";
import { Command, Subscription, UiSchema, View } from "effect/ui";
import { Html } from "effect/ui/html";
import type { ApiSchema as SchemaData } from "../core/api";
import {
  namedTypes,
  TYPE_KINDS,
  typeName,
  typesText,
  type NamedSchema as Named,
  type TypeKind as Kind,
} from "../core/api-types";
import { copyTypeClass } from "../core/copy-type-styles";
import { ApiSchema } from "./api-schema";
import { Button } from "./button";
import { Select } from "./select";
import {
  COPIED_FOR,
  COPY_WORD,
  CopyResult,
  copySays,
  copyText,
} from "./text-block";

export const TypeKind: Schema.Codec<Kind> = Schema.Literals([
  "typescript",
  "zod",
  "effect",
  "typebox",
]);
/** A schema with what to call its type. */
const NamedSchema: Schema.Codec<Named> = Schema.Struct({
  name: Schema.String,
  schema: ApiSchema,
});

export const CopyTypeProps = Schema.Struct({
  /** What to copy. `readSchema` makes one, and `inputTypes` and `outputTypes` make named ones from an endpoint. Nothing is drawn for null or an empty list. */
  schema: Schema.NullOr(Schema.Union([ApiSchema, Schema.Array(NamedSchema)])),
  /** What to call the type. Left out, it is the name in the document. */
  name: Schema.optional(Schema.String),
  /** The kind that is chosen, when you hold it yourself. */
  kind: Schema.optional(TypeKind),
  /** The kind that is chosen at first. Left out, it is `typescript`. */
  defaultKind: Schema.optional(TypeKind),
  /** Classes for the outer box. */
  className: Schema.optional(Schema.String),
});

export const CopyTypeEvents = UiSchema.TaggedEnum({
  /** Somebody chose a kind. */
  RequestedKind: { kind: TypeKind },
});

const CopyTypeMessage = UiSchema.TaggedEnum({
  ClickedCopy: {},
  PickedKind: { kind: TypeKind },
  SettledCopy: { result: CopyResult },
  PassedMoment: {},
});

const CopyTypes = Command.make(
  "CopyTypes",
  { args: { types: Schema.Array(NamedSchema), kind: TypeKind } },
  ({ types, kind }) =>
    Effect.map(copyText(typesText(types, kind)), (result) =>
      CopyTypeMessage.SettledCopy({ result }),
    ),
);

type Props = {
  readonly schema: SchemaData | readonly Named[] | null;
  readonly name?: string | undefined;
  readonly kind?: Kind | undefined;
};
const typesOf = ({ schema, name }: Props) => namedTypes(schema, name);

/** Copies the type of a value, for TypeScript alone or for a library. */
export const CopyType = Html.component({
  name: "CopyType",
  props: CopyTypeProps,
  model: Schema.Struct({
    picked: TypeKind,
    result: Schema.NullOr(CopyResult),
    copies: Schema.Number,
  }),
  message: CopyTypeMessage,
  events: CopyTypeEvents,
}).make({
  init: ($) => ({
    picked: $.props.defaultKind ?? "typescript",
    result: null,
    copies: 0,
  }),
  update: {
    ClickedCopy: ($) =>
      $.run(
        CopyTypes.make({
          types: typesOf($.props),
          kind: $.props.kind ?? $.model.picked,
        }),
      ),
    PickedKind: ($, { kind }) =>
      $.evolve({ picked: kind })
        .emit(CopyTypeEvents.RequestedKind({ kind }))
        .run(CopyTypes.make({ types: typesOf($.props), kind })),
    SettledCopy: ($, { result }) =>
      $.evolve({ result, copies: (count) => count + 1 }),
    PassedMoment: ($) => $.evolve({ result: null }),
  },
  subscriptions: ({ model }) => [
    model.result !== null &&
      Subscription.make("moment", [model.copies], () =>
        Stream.fromEffect(
          Effect.as(Effect.sleep(COPIED_FOR), CopyTypeMessage.PassedMoment()),
        ),
      ),
  ],
  view: (h, { picked, result }) => {
    const types = typesOf(h.props);
    if (types.length === 0) return View.text("");
    const names = types.map((each) => typeName(each.name)).join(" and ");
    return h.span
      .class(copyTypeClass.root, h.props.className)
      .attr("data-brick", "copy-type")
      .children(
        h.span
          .key("kind")
          .class(copyTypeClass.kind)
          .children(
            Select(h, {
              quiet: true,
              label: `Kind of type for ${names}`,
              value: h.props.kind ?? picked,
              onValueChange: (kind: Kind) =>
                CopyTypeMessage.PickedKind({ kind }),
              options: TYPE_KINDS,
            }),
          ),
        Button(h, { variant: "ghost", size: "text" })
          .class(copyTypeClass.copy)
          .attr("aria-label", `Copy type ${names}`)
          .on("click", CopyTypeMessage.ClickedCopy())
          .children(result === null ? "Copy type" : COPY_WORD[result]),
        copySays(h, result),
      );
  },
});
