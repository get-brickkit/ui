import { Effect, Schema } from "effect";
import { Command, Component, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { ChevronDown } from "lucide";
import {
  addToDraft,
  backToForm,
  editDraft,
  firstWrong,
  formSections,
  inputId,
  listOf,
  readDraft,
  removeFromDraft,
  writeByHand,
  type FormField,
  type FormSection,
  type RequestDraft as Draft,
} from "../core/api-draft";
import { methodClass } from "../core/api-styles";
import { revealHidden } from "../core/format";
import { onShortcut, SHORTCUTS } from "../core/kbd";
import { formClass } from "../core/request-form-styles";
import { ApiCall, ApiOperation, DraftPath, RequestDraft } from "./api-schema";
import { attach } from "./attach";
import { Button } from "./button";
import { Segmented } from "./choice";
import { Icon } from "./icon";
import { KbdGroup } from "./kbd";

export const RequestFormProps = Schema.Struct({
  /** The endpoint to call. `readOperation` makes it from an OpenAPI document. */
  operation: ApiOperation,
  /** What is typed so far, held by you. `startDraft` makes the first one. */
  draft: RequestDraft,
  /** A request is on its way, so another one has to wait. */
  sending: Schema.optional(Schema.Boolean),
  /** The field that is marked here, in the code and in the answer, such as `items.sku`. */
  marked: Schema.optional(Schema.NullOr(Schema.String)),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});

export const RequestFormEvents = UiSchema.TaggedEnum({
  /** Something in the form changed. It carries the whole new draft. */
  RequestedDraft: { draft: RequestDraft },
  /** Somebody sends the request, and nothing is wrong with its values. The form sends nothing itself. */
  RequestedSend: { call: ApiCall },
  /** Somebody points at a field, or leaves it, which is null. */
  RequestedMark: { field: Schema.NullOr(Schema.String) },
});

const RequestFormMessage = UiSchema.TaggedEnum({
  ChangedField: {
    path: DraftPath,
    value: Schema.NullOr(Schema.Union([Schema.String, Schema.Boolean])),
  },
  ClickedAdd: { path: DraftPath },
  /** `list` is the id of the button that gets the focus. */
  ClickedRemove: { path: DraftPath, list: Schema.String },
  ChangedJson: { json: Schema.String },
  PickedWay: { way: Schema.Literals(["form", "json"]) },
  MarkedField: { field: Schema.NullOr(Schema.String) },
  /** `id` is where the ids of the inputs start. */
  SubmittedForm: { id: Schema.String },
});

const FollowSend = attach("FollowSend", (form) =>
  onShortcut(form, "send", () => (form as HTMLFormElement).requestSubmit()),
);

const FocusInput = Command.make(
  "FocusInput",
  { args: { id: Schema.String } },
  ({ id }) =>
    Effect.as(
      Effect.sync(() => document.getElementById(id)?.focus()),
      Component.noop,
    ),
);

const RequestFormDef = Html.component({
  name: "RequestForm",
  props: RequestFormProps,
  model: Schema.Struct({
    /** Mistakes show from the first try to send on, and go as they are fixed. */
    tried: Schema.NullOr(Schema.String),
    /** Why the form cannot take what was written as JSON. */
    problem: Schema.NullOr(Schema.String),
  }),
  message: RequestFormMessage,
  events: RequestFormEvents,
  /** More controls, at the right of the method and the path. */
  slots: ["actions"],
});

const control = RequestFormDef.fragment(
  (h, id: string, row: FormField, describedBy: string | undefined) => {
    const { control: kind, value, required, path } = row;
    if (kind === "list" || kind === "group") return null;
    const change = (next: string | boolean) =>
      RequestFormMessage.ChangedField({ path, value: next });
    const shared = {
      "aria-label": revealHidden(row.label),
      "aria-describedby": describedBy,
    };
    if (kind === "switch") {
      return h.button
        .key("control")
        .id(id)
        .class(formClass.switch)
        .attrs({
          ...shared,
          type: "button",
          role: "switch",
          "aria-checked": `${value === true}`,
        })
        .on("click", change(value !== true))
        .children(h.span.class(formClass.thumb));
    }
    const text = typeof value === "string" ? value : "";
    const input = {
      ...shared,
      "aria-invalid": `${row.error !== null}`,
      "aria-required": `${required}`,
    } as const;
    if (kind === "choice") {
      return h.span
        .key("control")
        .class(formClass.pick)
        .children(
          h.select
            .id(id)
            .class(formClass.select)
            .attrs({ ...input, "data-empty": text === "" ? "true" : undefined })
            .on("change", ({ value: next }) => change(next))
            .children(
              h.option
                .key("none")
                .attr("value", "")
                .disabled(required)
                .selected(text === "")
                .children(required ? "Choose one" : "Leave out"),
              row.options.map((option) =>
                h.option
                  .key(`option ${option.value}`)
                  .attr("value", option.value)
                  .selected(option.value === text)
                  .children(revealHidden(option.label)),
              ),
            ),
          Icon(h, ChevronDown),
        );
    }
    const placeholder = required ? undefined : "Leave out";
    if (kind === "json" || kind === "area") {
      return h.textarea
        .key("control")
        .id(id)
        .class(formClass.area)
        .attrs({
          ...input,
          spellcheck: kind === "area" ? "true" : "false",
          placeholder:
            kind === "json"
              ? `JSON${required ? "" : ", or leave out"}`
              : placeholder,
        })
        .value(text)
        .on("input", ({ value: next }) => change(next));
    }
    return h.input
      .key("control")
      .id(id)
      .class(formClass.input)
      .attrs({
        ...input,
        type: kind === "password" ? "password" : "text",
        inputmode: kind === "number" ? "decimal" : undefined,
        autocomplete: "off",
        spellcheck: "false",
        placeholder,
      })
      .value(text)
      .on("input", ({ value: next }) => change(next));
  },
);

const rowOf = RequestFormDef.fragment((h, id: string, row: FormField) => {
  const { control: kind, action, error, path } = row;
  const hint = row.description ? `${id}-hint` : null;
  const wrong = error ? `${id}-error` : null;
  const mark = (field: string | null) =>
    RequestFormMessage.MarkedField({ field });
  const names = [
    h.span
      .key("name")
      .class(formClass.name, row.deprecated && "line-through")
      .children(revealHidden(row.name)),
    h.span.key("type").class(formClass.type).children(revealHidden(row.type)),
    row.required
      ? h.span.key("required").class(formClass.required).children("required")
      : null,
    row.deprecated
      ? h.span.key("old").class(formClass.type).children("deprecated")
      : null,
  ];
  const button = action
    ? h.button
        .key("action")
        .id(kind === "switch" ? `${id}-action` : id)
        .class(formClass.link)
        .attrs({
          type: "button",
          "aria-label": `${action.says}: ${revealHidden(row.label)}`,
          "aria-describedby": wrong ?? undefined,
          "aria-disabled": action.full ? "true" : undefined,
        })
        .on("click", () =>
          action.full
            ? undefined
            : action.does === "add"
              ? RequestFormMessage.ClickedAdd({ path })
              : RequestFormMessage.ChangedField({ path, value: null }),
        )
        .children(action.says)
    : null;
  return h.div
    .key(row.key)
    .class(formClass.row)
    .style(formClass.nested(row.depth))
    .attr("data-marked", h.props.marked === row.mark ? "true" : undefined)
    .on("pointerenter", mark(row.mark))
    .on("pointerleave", mark(null))
    .on("focusin", mark(row.mark))
    .on("focusout", mark(null))
    .children(
      h.div
        .key("about")
        .children(
          kind === "list" || kind === "group"
            ? h.span.class(formClass.names).children(names)
            : h.label.class(formClass.names).attr("for", id).children(names),
          row.description
            ? h.p
                .id(`${id}-hint`)
                .class(formClass.hint)
                .children(revealHidden(row.description))
            : null,
        ),
      h.div
        .key("value")
        .class(formClass.value)
        .children(
          h.div
            .class(formClass.line)
            .children(
              control(
                h,
                id,
                row,
                [hint, wrong].filter(Boolean).join(" ") || undefined,
              ),
              button,
            ),
          error
            ? h.p
                .id(`${id}-error`)
                .class(formClass.error)
                .children(revealHidden(error))
            : null,
        ),
    );
});

const sectionOf = RequestFormDef.fragment(
  (h, id: string, section: FormSection, problem: string | null) => {
    const wrong = problem && section.json !== null ? problem : section.error;
    const at = `${id}-${section.id}`;
    return h.section
      .key(section.id)
      .class(formClass.section)
      .attr("aria-labelledby", `${at}-title`)
      .children(
        h.header.class(formClass.sectionHead).children(
          h.h3
            .id(`${at}-title`)
            .class(formClass.sectionTitle)
            .children(section.title),
          section.ways
            ? Segmented(h, {
                label: "Write the body as",
                value: section.json === null ? "form" : "json",
                onValueChange: (way: "form" | "json") =>
                  RequestFormMessage.PickedWay({ way }),
                options: [
                  ["form", "Form"],
                  ["json", "JSON"],
                ],
              })
            : null,
        ),
        section.note
          ? h.p
              .key("note")
              .id(`${at}-note`)
              .class(formClass.hint, "mb-2")
              .children(revealHidden(section.note))
          : null,
        section.json === null
          ? null
          : h.textarea
              .id(`${id}-${inputId(section)}`)
              .class(formClass.json)
              .attrs({
                "aria-label": section.title,
                "aria-invalid": `${wrong !== null}`,
                "aria-describedby": `${at}-error`,
                spellcheck: "false",
              })
              .value(section.json)
              .on("input", ({ value }) =>
                RequestFormMessage.ChangedJson({ json: value }),
              ),
        section.rows.map((row, index) =>
          row.kind === "remove"
            ? h.button
                .key(row.key)
                .class(formClass.link, "mb-3 block")
                .style(formClass.nested(row.depth + 0.7))
                .attrs({
                  type: "button",
                  "aria-label": revealHidden(row.label),
                })
                .on(
                  "click",
                  RequestFormMessage.ClickedRemove({
                    path: row.path,
                    list: `${id}-${listOf(section, row.path)}`,
                  }),
                )
                .children(row.says)
            : rowOf(h, `${id}-${inputId(section, index)}`, row),
        ),
        wrong
          ? h.p
              .key("error")
              .id(`${at}-error`)
              .class(formClass.error)
              .attr("role", "alert")
              .children(revealHidden(wrong))
          : null,
      );
  },
);

/** A form for one endpoint, made from what its document says. */
export const RequestForm = RequestFormDef.make({
  init: () => ({ tried: null, problem: null }),
  update: ($, message) => {
    const { operation, draft, sending = false } = $.props;
    const change = (next: Draft) =>
      $.evolve({ problem: null }).emit(
        RequestFormEvents.RequestedDraft({ draft: next }),
      );
    return RequestFormMessage.match(message, {
      ChangedField: ({ path, value }) => change(editDraft(draft, path, value)),
      ClickedAdd: ({ path }) => change(addToDraft(operation, draft, path)),
      ClickedRemove: ({ path, list }) =>
        // The button goes away, and the focus would go with it.
        change(removeFromDraft(draft, path)).run(FocusInput.make({ id: list })),
      ChangedJson: ({ json }) => change({ ...draft, json }),
      PickedWay: ({ way }) => {
        if (way === "json") return change(writeByHand(operation, draft));
        const next = backToForm(operation, draft);
        // Going on would lose what was written.
        return "problem" in next
          ? $.evolve({ problem: next.problem })
          : change(next);
      },
      MarkedField: ({ field }) =>
        $.emit(RequestFormEvents.RequestedMark({ field })),
      SubmittedForm: ({ id }) => {
        if (sending) return $.model;
        const { call, errors } = readDraft(operation, draft);
        if (errors.size === 0) {
          return $.evolve({ tried: null }).emit(
            RequestFormEvents.RequestedSend({ call }),
          );
        }
        const first = firstWrong(formSections(operation, draft, errors));
        const next = $.evolve({ tried: operation.id });
        return first
          ? next.run(FocusInput.make({ id: `${id}-${first}` }))
          : next;
      },
    });
  },
  view: (h, { tried, problem }) => {
    const { operation, draft, sending = false, className } = h.props;
    const id = h.id("form");
    const { errors } = readDraft(operation, draft);
    const sections = formSections(
      operation,
      draft,
      tried === operation.id ? errors : new Map(),
    );
    return h.form
      .class(formClass.root, className)
      .attrs({
        novalidate: "",
        "data-brick": "request-form",
        "aria-label": "Request",
      })
      .onMount(FollowSend())
      .on("submit", RequestFormMessage.SubmittedForm({ id }))
      .children(
        h.header.class(formClass.head).children(
          h.h2.class(formClass.title).children(revealHidden(operation.title)),
          operation.description
            ? h.p
                .key("about")
                .class(formClass.about)
                .children(revealHidden(operation.description))
            : null,
          h.div
            .key("address")
            .class(formClass.addressLine)
            .children(
              h.p.class(formClass.address).children(
                h.span
                  .key("method")
                  .class(methodClass(operation.method))
                  .children(revealHidden(operation.method)),
                h.span
                  .key("path")
                  .class(formClass.path)
                  .children(
                    operation.path.split(/(\{[^{}]+\})/).map((piece, index) =>
                      h.span
                        .key(String(index))
                        .class(index % 2 ? formClass.slot : "")
                        .children(revealHidden(piece)),
                    ),
                  ),
              ),
              h.slots.actions,
            ),
        ),
        sections.map((section) => sectionOf(h, id, section, problem)),
        h.footer.class(formClass.foot).children(
          Button(h, { variant: "primary", size: "md" })
            .class(formClass.send)
            .attrs({
              type: "submit",
              "aria-keyshortcuts": SHORTCUTS.send.aria,
              "aria-disabled": sending ? "true" : undefined,
            })
            .children(
              sending ? "Sending" : "Send",
              KbdGroup(h, {
                props: {
                  keys: SHORTCUTS.send.keys,
                  tone: "inherit",
                  silent: true,
                },
              }),
            ),
        ),
      );
  },
});
