"use client";

import { useId, useRef, useState } from "react";
import { ditherMaskStyle } from "@/lib/dither";
import { filterClass } from "../core/filter-styles";
import { formatCount, revealHidden } from "../core/format";
import {
  clearFilters,
  hasFilters,
  shownOptions,
  toggleFilter,
  type FilterGroup,
  type RequestFilters,
} from "../core/requests";
import { cx, panelHead } from "../core/styles";
import { Button } from "./button";
import { Checkbox } from "./choice";
import { Input } from "./input";
import { Notice } from "./notice";

export type FilterPanelProps = {
  /** The options with their counts. `filterGroups` makes them. */
  groups: readonly FilterGroup[];
  /** The search and the choices, held by you. */
  filters: RequestFilters;
  /** Runs with the new filters on every change. */
  onFiltersChange: (filters: RequestFilters) => void;
  /** Shows a placeholder while the counts load. */
  loading?: boolean | undefined;
  /** Says why the counts could not be loaded. */
  error?: string | null | undefined;
  /** Adds a button to load them again. */
  onRetry?: (() => void) | undefined;
  /** Classes for the outer box, for its size or to take its frame away. */
  className?: string | undefined;
};

const texture = ditherMaskStyle(0.5);

/** Lists of options with counts, and a search. */
export function FilterPanel({
  groups,
  filters,
  onFiltersChange,
  loading = false,
  error,
  onRetry,
  className,
}: FilterPanelProps) {
  const title = useRef<HTMLHeadingElement>(null);
  const clear = () => {
    onFiltersChange(clearFilters(filters));
    // The button goes away, and the focus would go with it.
    title.current?.focus({ preventScroll: true });
  };
  return (
    <section
      className={cx(filterClass.root, className)}
      data-brick="filter-panel"
      aria-label="Filters"
    >
      <header className={panelHead.root}>
        <h2 ref={title} tabIndex={-1} className={panelHead.title}>
          Filters
        </h2>
        {hasFilters(filters) ? (
          <Button variant="ghost" size="text" onClick={clear}>
            Clear all
          </Button>
        ) : null}
      </header>
      <Input
        type="search"
        aria-label="Search requests"
        placeholder="Search route or message"
        className={filterClass.search}
        value={filters.search}
        onChange={(event) =>
          onFiltersChange({ ...filters, search: event.target.value })
        }
      />
      {error ? (
        <Notice
          alert
          title="Could not load the filters"
          text={error}
          action={onRetry ? <Button onClick={onRetry}>Try again</Button> : null}
        />
      ) : loading ? (
        <Placeholder />
      ) : (
        groups.map((group) => (
          <Group
            key={group.id}
            group={group}
            chosen={filters[group.id]}
            onToggle={(value) =>
              onFiltersChange(toggleFilter(filters, group.id, value))
            }
          />
        ))
      )}
    </section>
  );
}

function Group({
  group,
  chosen,
  onToggle,
}: {
  group: FilterGroup;
  chosen: readonly string[];
  onToggle: (value: string) => void;
}) {
  const id = useId();
  const [all, setAll] = useState(false);
  const { options } = group;
  const most = options.reduce((max, each) => Math.max(max, each.count), 1);
  const shown = shownOptions(options, chosen, all);
  return (
    <fieldset className={filterClass.group}>
      <legend className={filterClass.legend}>
        {revealHidden(group.title)}
      </legend>
      {options.length === 0 ? (
        <p className={filterClass.legend}>Nothing to choose yet</p>
      ) : null}
      {shown.map((option, index) => (
        <label
          key={option.value}
          htmlFor={`${id}-${index}`}
          className={filterClass.option}
          data-chosen={chosen.includes(option.value) || undefined}
        >
          <Checkbox
            id={`${id}-${index}`}
            checked={chosen.includes(option.value)}
            onCheckedChange={() => onToggle(option.value)}
          />
          <span className={filterClass.name} title={revealHidden(option.label)}>
            {revealHidden(option.label) || "(empty)"}
          </span>
          <span className={filterClass.count}>{formatCount(option.count)}</span>
          <span
            aria-hidden="true"
            className={filterClass.bar}
            style={{ ...texture, width: `${(option.count / most) * 100}%` }}
          />
        </label>
      ))}
      {options.length > shown.length || all ? (
        <Button
          variant="ghost"
          size="text"
          className="mt-1 -ml-1"
          aria-expanded={all}
          onClick={() => setAll(!all)}
        >
          {all
            ? "Show fewer"
            : `Show ${formatCount(options.length - shown.length)} more`}
        </Button>
      ) : null}
    </fieldset>
  );
}

const WIDTHS = ["w-2/3", "w-1/2", "w-3/5", "w-2/5", "w-1/2", "w-1/3"];

function Placeholder() {
  return (
    <div role="status">
      <span className="sr-only">Loading the filters</span>
      {WIDTHS.map((width, index) => (
        <div key={index} className={filterClass.option}>
          <span className={cx(filterClass.loading, width)} />
        </div>
      ))}
    </div>
  );
}
