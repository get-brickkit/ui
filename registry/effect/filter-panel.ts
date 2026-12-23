import { Schema } from "effect";
import { Component, UiSchema } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";
import { texture } from "../core/dither";
import { filterClass } from "../core/filter-styles";
import { formatCount, revealHidden } from "../core/format";
import {
  clearFilters,
  hasFilters,
  shownOptions,
  toggleFilter,
  type FilterGroup as Group,
} from "../core/requests";
import { panelHead } from "../core/styles";
import { Button } from "./button";
import { Checkbox } from "./choice";
import { Input } from "./input";
import { Notice } from "./notice";
import { FilterGroup, RequestFilters } from "./request-schema";

export const FilterPanelProps = Schema.Struct({
  /** The options with their counts. `filterGroups` makes them. */
  groups: Schema.Array(FilterGroup),
  /** The search and the choices, held by you. */
  filters: RequestFilters,
  /** Shows a placeholder while the counts load. */
  loading: Schema.optional(Schema.Boolean),
  /** Says why the counts could not be loaded. */
  error: Schema.optional(Schema.NullOr(Schema.String)),
  /** Adds a button to load them again, which sends `RequestedRetry`. */
  canRetry: Schema.optional(Schema.Boolean),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});

export const FilterPanelEvents = UiSchema.TaggedEnum({
  /** Somebody searched, or chose an option. It carries all of the new filters. */
  RequestedFilters: { filters: RequestFilters },
  /** Somebody wants to load the counts again. */
  RequestedRetry: {},
});

const FilterPanelMessage = UiSchema.TaggedEnum({
  UpdatedSearch: { search: Schema.String },
  ToggledOption: {
    group: Schema.Literals(["outcome", "service", "method"]),
    value: Schema.String,
  },
  ToggledGroup: { group: Schema.String },
  ClickedClear: {},
  ClickedRetry: {},
});

const FilterPanelDef = Html.component({
  name: "FilterPanel",
  props: FilterPanelProps,
  // The groups that show all of their options.
  model: Schema.Struct({ open: Schema.Array(Schema.String) }),
  message: FilterPanelMessage,
  events: FilterPanelEvents,
});

const Title = Html.ref("FilterPanelTitle", "h2");

const dots = texture(0.5);

const groupOf = FilterPanelDef.fragment((h, group: Group, all: boolean) => {
  const { options } = group;
  const chosen = h.props.filters[group.id];
  const most = options.reduce((max, each) => Math.max(max, each.count), 1);
  const shown = shownOptions(options, chosen, all);
  return h.fieldset
    .key(group.id)
    .class(filterClass.group)
    .children(
      h.legend.class(filterClass.legend).children(revealHidden(group.title)),
      options.length === 0
        ? h.p.class(filterClass.legend).children("Nothing to choose yet")
        : null,
      shown.map((option) => {
        const checked = chosen.includes(option.value);
        return h.label
          .key(option.value)
          .class(filterClass.option)
          .attr("data-chosen", checked ? "true" : undefined)
          .children(
            Checkbox(h, {
              checked,
              onCheckedChange: () =>
                FilterPanelMessage.ToggledOption({
                  group: group.id,
                  value: option.value,
                }),
            }),
            h.span
              .class(filterClass.name)
              .attr("title", revealHidden(option.label))
              .children(revealHidden(option.label) || "(empty)"),
            h.span.class(filterClass.count).children(formatCount(option.count)),
            h.span
              .class(filterClass.bar)
              .attr("aria-hidden", "true")
              .style({ ...dots, width: `${(option.count / most) * 100}%` }),
          );
      }),
      options.length > shown.length || all
        ? Button(h, { variant: "ghost", size: "text" })
            .class("mt-1 -ml-1")
            .attr("aria-expanded", `${all}`)
            .on("click", FilterPanelMessage.ToggledGroup({ group: group.id }))
            .children(
              all
                ? "Show fewer"
                : `Show ${formatCount(options.length - shown.length)} more`,
            )
        : null,
    );
});

const WIDTHS = ["w-2/3", "w-1/2", "w-3/5", "w-2/5", "w-1/2", "w-1/3"];

const placeholder = <M>(h: Html.H<M>) =>
  h.div.attr("role", "status").children(
    h.span.class("sr-only").children("Loading the filters"),
    WIDTHS.map((width) =>
      h.div
        .class(filterClass.option)
        .children(h.span.class(filterClass.loading, width)),
    ),
  );

/** Lists of options with counts, and a search. */
export const FilterPanel = FilterPanelDef.make({
  init: () => ({ open: [] }),
  update: {
    UpdatedSearch: ($, { search }) =>
      $.emit(
        FilterPanelEvents.RequestedFilters({
          filters: { ...$.props.filters, search },
        }),
      ),
    ToggledOption: ($, { group, value }) =>
      $.emit(
        FilterPanelEvents.RequestedFilters({
          filters: toggleFilter($.props.filters, group, value),
        }),
      ),
    ToggledGroup: ($, { group }) =>
      $.evolve({
        open: (open) =>
          open.includes(group)
            ? open.filter((each) => each !== group)
            : [...open, group],
      }),
    ClickedClear: ($) =>
      $.emit(
        FilterPanelEvents.RequestedFilters({
          filters: clearFilters($.props.filters),
        }),
      ).run(
        // The button goes away, and the focus would go with it.
        HtmlCommand.focus(Title, () => Component.noop, {
          preventScroll: true,
        }),
      ),
    ClickedRetry: ($) => $.emit(FilterPanelEvents.RequestedRetry()),
  },
  view: (h, model) => {
    const {
      groups,
      filters,
      loading = false,
      error,
      canRetry = false,
      className,
    } = h.props;
    return h.section
      .class(filterClass.root, className)
      .attrs({ "data-brick": "filter-panel", "aria-label": "Filters" })
      .children(
        h.header
          .class(panelHead.root)
          .children(
            h.h2
              .ref(Title)
              .class(panelHead.title)
              .attr("tabindex", "-1")
              .children("Filters"),
            hasFilters(filters)
              ? Button(h, { variant: "ghost", size: "text" })
                  .on("click", FilterPanelMessage.ClickedClear())
                  .children("Clear all")
              : null,
          ),
        Input(h)
          .class(filterClass.search)
          .attrs({
            type: "search",
            "aria-label": "Search requests",
            placeholder: "Search route or message",
          })
          .value(filters.search)
          .on("input", ({ value }) =>
            FilterPanelMessage.UpdatedSearch({ search: value }),
          ),
        error
          ? Notice(h, {
              alert: true,
              title: "Could not load the filters",
              text: error,
              action: canRetry
                ? [
                    Button(h)
                      .on("click", FilterPanelMessage.ClickedRetry())
                      .children("Try again"),
                  ]
                : [],
            })
          : loading
            ? placeholder(h)
            : groups.map((group) =>
                groupOf(h, group, model.open.includes(group.id)),
              ),
      );
  },
});
