"use client";

import {
  Checkbox as UiCheckbox,
  CheckboxIndicator,
} from "@ui-sdk/react/checkbox";
import {
  SegmentedControl,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import {
  Select as UiSelect,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { Check, ChevronDown } from "lucide-react";
import { checkboxClass, cx, segmentedClass, selectClass } from "../core/styles";

/** One of many, from a list that opens. */
export function Select({
  label,
  value,
  onValueChange,
  options,
  placeholder,
  wide = false,
  id,
  describedBy,
  invalid,
}: {
  /** Names the control for screen readers. */
  label: string;
  value: string | null;
  onValueChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
  placeholder?: string;
  /** As wide and tall as an input. */
  wide?: boolean;
  id?: string | undefined;
  describedBy?: string | undefined;
  invalid?: boolean | undefined;
}) {
  return (
    <UiSelect
      items={options}
      value={value}
      onValueChange={(next) => next !== null && onValueChange(next)}
      {...(placeholder === undefined ? {} : { placeholder })}
    >
      <SelectTrigger
        id={id}
        aria-label={label}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        className={cx(
          selectClass.trigger,
          wide ? selectClass.wide : selectClass.narrow,
        )}
      >
        <SelectValue className={selectClass.value} />
        <ChevronDown aria-hidden="true" />
      </SelectTrigger>
      <SelectContent sideOffset={4} className={selectClass.content}>
        {options.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            className={selectClass.item}
          >
            {option.label}
            <SelectItemIndicator>
              <Check aria-hidden="true" />
            </SelectItemIndicator>
          </SelectItem>
        ))}
      </SelectContent>
    </UiSelect>
  );
}

/** One of a few, all in view. */
export function Segmented<T extends string>({
  label,
  value,
  onValueChange,
  options,
}: {
  label: string;
  value: T;
  onValueChange: (value: T) => void;
  options: ReadonlyArray<readonly [value: T, label: string]>;
}) {
  return (
    <SegmentedControl<T>
      aria-label={label}
      value={value}
      onValueChange={(next) => next !== null && onValueChange(next)}
      className={segmentedClass.root}
    >
      {options.map(([each, text]) => (
        <SegmentedControlItem
          key={each}
          value={each}
          className={segmentedClass.item}
        >
          {text}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}

export function Checkbox({
  id,
  checked,
  onCheckedChange,
  describedBy,
}: {
  id?: string | undefined;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  describedBy?: string | undefined;
}) {
  return (
    <UiCheckbox
      id={id}
      checked={checked}
      onCheckedChange={(next) => onCheckedChange(next === true)}
      aria-describedby={describedBy}
      className={checkboxClass}
    >
      <CheckboxIndicator>
        <Check aria-hidden="true" />
      </CheckboxIndicator>
    </UiCheckbox>
  );
}
