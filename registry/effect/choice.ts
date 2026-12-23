import "@ui-sdk/web/checkbox";
import "@ui-sdk/web/segmented-control";
import "@ui-sdk/web/select";
import { Schema } from "effect";
import { Html } from "effect/ui/html";
import { Check, ChevronDown } from "lucide";
import { checkboxClass, cx, segmentedClass, selectClass } from "../core/styles";
import { Icon } from "./icon";

const UiSelect = Html.customElement({
  tag: "ui-select",
  properties: {
    value: Schema.NullOr(Schema.String),
    items: Schema.Array(
      Schema.Struct({
        value: Schema.String,
        label: Schema.String,
        keywords: Schema.optional(Schema.Array(Schema.String)),
      }),
    ),
  },
  events: {
    valuechange: Schema.Struct({ value: Schema.NullOr(Schema.String) }),
  },
});
const UiSelectTrigger = Html.customElement({ tag: "ui-select-trigger" });
const UiSelectValue = Html.customElement({ tag: "ui-select-value" });
const UiSelectContent = Html.customElement({ tag: "ui-select-content" });
const UiSelectInput = Html.customElement({ tag: "ui-select-input" });
const UiSelectEmpty = Html.customElement({ tag: "ui-select-empty" });
const UiSelectList = Html.customElement({ tag: "ui-select-list" });
const UiSelectItem = Html.customElement({ tag: "ui-select-item" });
const UiSelectItemIndicator = Html.customElement({
  tag: "ui-select-item-indicator",
});

/** One of many, from a list that opens. */
export const Select = <M, T extends string>(
  h: Html.H<M>,
  options: {
    readonly label: string;
    readonly value: T;
    readonly onValueChange: (value: T) => M;
    /** `keywords` are found by the search as well. Keep it the same between renders. */
    readonly options: ReadonlyArray<{
      readonly value: T;
      readonly label: string;
      readonly keywords?: readonly string[];
    }>;
    /** Puts a search with this name above the list. */
    readonly search?: string;
    /** Without a frame, for a line of text. */
    readonly quiet?: boolean;
  },
) => {
  const { label, value, search } = options;
  const items = options.options.map((option) =>
    UiSelectItem(h)
      .key(option.value)
      .attr("value", option.value)
      .class(selectClass.item)
      .children(
        option.label,
        UiSelectItemIndicator(h).children(Icon(h, Check)),
      ),
  );
  return UiSelect(h)
    .prop("items", options.options)
    .prop("value", value)
    .on(
      "valuechange",
      ({ value: next }) =>
        next === null ? undefined : options.onValueChange(next as T),
      { preventDefault: "always" },
    )
    .children(
      UiSelectTrigger(h).children(
        h.button
          .class(
            options.quiet
              ? selectClass.quiet
              : cx(selectClass.trigger, selectClass.narrow),
          )
          .attrs({ type: "button", "aria-label": label })
          .children(
            UiSelectValue(h).class(selectClass.value),
            Icon(h, ChevronDown),
          ),
      ),
      UiSelectContent(h)
        .class(
          selectClass.content,
          search ? selectClass.searched : selectClass.list,
        )
        .attr("side-offset", "4")
        .children(
          search
            ? [
                UiSelectInput(h)
                  .key("search")
                  .children(
                    h.input
                      .class(selectClass.search)
                      .attrs({ "aria-label": search, placeholder: search }),
                  ),
                UiSelectEmpty(h)
                  .key("none")
                  .class(selectClass.none)
                  .children("Nothing found"),
                UiSelectList(h)
                  .key("list")
                  .class(selectClass.list)
                  .children(items),
              ]
            : items,
        ),
    );
};

const UiSegmentedControl = Html.customElement({
  tag: "ui-segmented-control",
  properties: { value: Schema.NullOr(Schema.String) },
  events: {
    valuechange: Schema.Struct({ value: Schema.NullOr(Schema.String) }),
  },
});
const UiSegmentedControlItem = Html.customElement({
  tag: "ui-segmented-control-item",
});

/** One of a few, all in view. */
export const Segmented = <M, T extends string>(
  h: Html.H<M>,
  options: {
    readonly label: string;
    readonly value: T;
    readonly onValueChange: (value: T) => M;
    readonly options: ReadonlyArray<readonly [value: T, label: string]>;
  },
) =>
  UiSegmentedControl(h)
    .attr("aria-label", options.label)
    .class(segmentedClass.root)
    .prop("value", options.value)
    .on(
      "valuechange",
      ({ value }) =>
        value === null ? undefined : options.onValueChange(value as T),
      // The value is yours, so the control waits for you to change it.
      { preventDefault: "always" },
    )
    .children(
      options.options.map(([value, text]) =>
        UiSegmentedControlItem(h)
          .key(value)
          .attr("value", value)
          .class(segmentedClass.item)
          .children(text),
      ),
    );

const UiCheckbox = Html.customElement({
  tag: "ui-checkbox",
  properties: { checked: Schema.Boolean },
  events: { checkedchange: Schema.Struct({ value: Schema.Boolean }) },
});
const UiCheckboxIndicator = Html.customElement({
  tag: "ui-checkbox-indicator",
});

export const Checkbox = <M>(
  h: Html.H<M>,
  options: {
    readonly checked: boolean;
    readonly onCheckedChange: (checked: boolean) => M;
  },
) =>
  UiCheckbox(h)
    .class(checkboxClass)
    .prop("checked", options.checked)
    .on("checkedchange", ({ value }) => options.onCheckedChange(value), {
      preventDefault: "always",
    })
    .children(UiCheckboxIndicator(h).children(Icon(h, Check)));
