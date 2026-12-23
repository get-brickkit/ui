import "@ui-sdk/web/checkbox";
import "@ui-sdk/web/segmented-control";
import { Schema } from "effect";
import { Html } from "effect/ui/html";
import { Check } from "lucide";
import { checkboxClass, segmentedClass } from "../core/styles";
import { Icon } from "./icon";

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
