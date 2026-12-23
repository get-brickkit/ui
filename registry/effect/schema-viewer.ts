import { Schema } from "effect";
import { Component, UiSchema } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";
import { ChevronDown, ChevronRight } from "lucide";
import { revealHidden } from "../core/format";
import { schemaRows, type SchemaRow } from "../core/schema-rows";
import { schemaClass } from "../core/schema-viewer-styles";
import { panelHead } from "../core/styles";
import { ApiSchema } from "./api-schema";
import { Button } from "./button";
import { Icon } from "./icon";
import { Notice } from "./notice";

export const SchemaViewerProps = Schema.Struct({
  /** What to show. `readSchema` makes it from an OpenAPI document. Null when there is none. */
  schema: Schema.NullOr(ApiSchema),
  /** What the value is, such as "Order". Left out, it is the name in the document. */
  title: Schema.optional(Schema.String),
  /** Shows a placeholder while the document loads. */
  loading: Schema.optional(Schema.Boolean),
  /** Says why the document could not be loaded. */
  error: Schema.optional(Schema.NullOr(Schema.String)),
  /** Adds a button to load it again, which sends `RequestedRetry`. */
  canRetry: Schema.optional(Schema.Boolean),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});

export const SchemaViewerEvents = UiSchema.TaggedEnum({
  /** Somebody wants to load the document again. */
  RequestedRetry: {},
});

const SchemaViewerMessage = UiSchema.TaggedEnum({
  ClickedRow: { key: Schema.String },
  ClickedRetry: {},
});

const Title = Html.ref("SchemaViewerTitle", "h2");

const rowOf = <M>(h: Html.H<M>, row: SchemaRow, turn: M) => {
  const { open } = row;
  const names = [
    row.alternative
      ? h.span.key("which").class(schemaClass.type).children(row.alternative)
      : null,
    row.name === null
      ? null
      : h.span
          .key("name")
          .class(schemaClass.name, row.deprecated && "line-through")
          .children(revealHidden(row.name)),
    h.span.key("type").class(schemaClass.type).children(revealHidden(row.type)),
    row.required
      ? h.span.key("required").class(schemaClass.required).children("required")
      : null,
    row.deprecated
      ? h.span.key("old").class(schemaClass.type).children("deprecated")
      : null,
  ];
  return h.div
    .key(row.key)
    .class(schemaClass.row)
    .attr("role", "listitem")
    .style(schemaClass.inside(row.depth))
    .children(
      open === null
        ? h.div.class(schemaClass.names).children(names)
        : h.button
            .class(schemaClass.fold)
            .attrs({ type: "button", "aria-expanded": `${open}` })
            .on("click", turn)
            .children(
              h.span.class(schemaClass.names).children(names),
              Icon(h, open ? ChevronDown : ChevronRight),
            ),
      row.description
        ? h.p
            .key("about")
            .class(schemaClass.about)
            .children(revealHidden(row.description))
        : null,
      row.facts.length > 0
        ? h.p
            .key("facts")
            .class(schemaClass.facts)
            .children(revealHidden(row.facts.join(", ")))
        : null,
    );
};

const WIDTHS = ["w-2/3", "w-1/2", "w-3/4", "w-2/5"];

const placeholder = <M>(h: Html.H<M>) =>
  h.div.attr("role", "status").children(
    h.span.class("sr-only").children("Loading the schema"),
    WIDTHS.map((width) =>
      h.div
        .key(width)
        .class("flex h-12 items-center")
        .children(h.span.class(schemaClass.loading, width)),
    ),
  );

/** The fields of a value: what each one has to be and what it is for. */
export const SchemaViewer = Html.component({
  name: "SchemaViewer",
  props: SchemaViewerProps,
  /** The rows that somebody opened or closed. */
  model: Schema.Struct({ turned: Schema.Array(Schema.String) }),
  message: SchemaViewerMessage,
  events: SchemaViewerEvents,
  /** More controls, at the right of the title. */
  slots: ["actions"],
}).make({
  init: () => ({ turned: [] }),
  update: {
    ClickedRow: ($, { key }) =>
      $.evolve({
        turned: (turned) =>
          turned.includes(key)
            ? turned.filter((each) => each !== key)
            : [...turned, key],
      }),
    ClickedRetry: ($) =>
      $.emit(SchemaViewerEvents.RequestedRetry()).run(
        // The button goes away, and the focus would go with it.
        HtmlCommand.focus(Title, () => Component.noop, { preventScroll: true }),
      ),
  },
  view: (h, { turned }) => {
    const {
      schema,
      title,
      loading = false,
      error,
      canRetry = false,
      className,
    } = h.props;
    const heading = revealHidden(title ?? schema?.name ?? "") || "Schema";
    return h.section
      .class(schemaClass.root, className)
      .attrs({ "data-brick": "schema-viewer", "aria-label": heading })
      .children(
        h.header
          .class(panelHead.root)
          .children(
            h.h2
              .ref(Title)
              .class(panelHead.title)
              .attr("tabindex", "-1")
              .children(heading),
            h.slots.actions,
          ),
        error
          ? Notice(h, {
              alert: true,
              title: "Could not load the schema",
              text: error,
              action: canRetry
                ? [
                    Button(h)
                      .on("click", SchemaViewerMessage.ClickedRetry())
                      .children("Try again"),
                  ]
                : [],
            })
          : loading
            ? placeholder(h)
            : schema
              ? [
                  schema.description
                    ? h.p
                        .class(schemaClass.about)
                        .children(revealHidden(schema.description))
                    : null,
                  h.div
                    .key("rows")
                    .class(schemaClass.rows)
                    .attr("role", "list")
                    .children(
                      schemaRows(schema, turned).map((row) =>
                        rowOf(
                          h,
                          row,
                          SchemaViewerMessage.ClickedRow({ key: row.key }),
                        ),
                      ),
                    ),
                ]
              : Notice(h, {
                  title: "No schema",
                  text: "The document does not describe this value.",
                }),
      );
  },
});
