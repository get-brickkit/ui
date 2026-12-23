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
  SelectEmpty,
  SelectInput,
  SelectItem,
  SelectItemIndicator,
  SelectList,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { Check, ChevronDown } from "lucide-react";
import { checkboxClass, cx, segmentedClass, selectClass } from "../core/styles";

/** One of many, from a list that opens. */
export function Select<T extends string>({
  label,
  value,
  onValueChange,
  options,
  placeholder,
  wide = false,
  quiet = false,
  search,
  id,
  describedBy,
  invalid,
}: {
  /** Names the control for screen readers. */
  label: string;
  value: T | null;
  onValueChange: (value: T) => void;
  /** `keywords` are found by the search as well. */
  options: Array<{ value: T; label: string; keywords?: string[] }>;
  placeholder?: string;
  /** As wide and tall as an input. */
  wide?: boolean;
  /** Without a frame, for a line of text. */
  quiet?: boolean;
  /** Puts a search with this name above the list. */
  search?: string;
  id?: string | undefined;
  describedBy?: string | undefined;
  invalid?: boolean | undefined;
}) {
  const items = options.map((option) => (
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
  ));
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
        className={
          quiet
            ? selectClass.quiet
            : cx(
                selectClass.trigger,
                wide ? selectClass.wide : selectClass.narrow,
              )
        }
      >
        <SelectValue className={selectClass.value} />
        <ChevronDown aria-hidden="true" />
      </SelectTrigger>
      <SelectContent
        sideOffset={4}
        className={cx(
          selectClass.content,
          search ? selectClass.searched : selectClass.list,
        )}
      >
        {search ? (
          <>
            <SelectInput
              aria-label={search}
              placeholder={search}
              className={selectClass.search}
            />
            <SelectEmpty className={selectClass.none}>
              Nothing found
            </SelectEmpty>
            <SelectList className={selectClass.list}>{items}</SelectList>
          </>
        ) : (
          items
        )}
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
