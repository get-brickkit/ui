import { useState } from "react";
import {
  filterGroups,
  NO_FILTERS,
  type FilterGroup,
  type RequestFilters,
} from "../registry/core/requests";
import { FilterPanel } from "../registry/react/filter-panel";
import { defineExample } from "./define";
import { REQUESTS } from "./requests";

type Props = {
  groups: FilterGroup[];
  first?: RequestFilters;
  loading?: boolean;
  error?: string;
};

function View({ first, groups, ...props }: Props) {
  const [filters, setFilters] = useState(first ?? NO_FILTERS);
  return (
    <div className="max-w-90">
      <FilterPanel
        {...props}
        // The preview counts again, as a real screen does.
        groups={
          groups.length === 3 && filters !== first
            ? filterGroups(REQUESTS, filters)
            : groups
        }
        filters={filters}
        onFiltersChange={setFilters}
      />
    </div>
  );
}

const failures = { ...NO_FILTERS, outcome: ["server"] };
const many: FilterGroup = {
  id: "service",
  title: "Service",
  options: Array.from({ length: 12 }, (_, index) => ({
    value: `worker-${index + 1}`,
    label: `worker-${index + 1}`,
    count: 60 - index * 5,
  })),
};

export default defineExample<Props>({
  states: [
    {
      id: "open",
      title: "Nothing chosen",
      meaning: "Each number is what you get by choosing that option.",
      cause: "`filters` is `NO_FILTERS`",
      props: { groups: filterGroups(REQUESTS, NO_FILTERS) },
      shows: ["Succeeded", "Server error", "Running", "catalog", "PATCH"],
      hides: ["Clear all"],
    },
    {
      id: "chosen",
      title: "Chosen",
      meaning:
        "The other groups count server errors only. The outcomes still count everything, so you can add one.",
      cause: "`filters` has a choice",
      props: { groups: filterGroups(REQUESTS, failures), first: failures },
      shows: ["Server error"],
      buttons: ["Clear all"],
    },
    {
      id: "many",
      title: "Many options",
      meaning: "A long group shows eight options, and what you chose.",
      cause: "A group has more than eight options",
      props: { groups: [many] },
      shows: ["worker-8"],
      hides: ["worker-9"],
      buttons: ["Show 4 more"],
    },
    {
      id: "loading",
      title: "Loading",
      meaning: "The counts are not here yet. The search works already.",
      cause: "`loading` is set",
      props: { groups: [], loading: true },
      shows: ["Loading the filters"],
    },
    {
      id: "error",
      title: "Failed to load",
      meaning: "The counts could not be read.",
      cause: "`error` is set",
      props: { groups: [], error: "The server answered 500." },
      shows: ["Could not load the filters"],
    },
  ],
  View,
  code: {
    imports: `import { useState } from "react";
import { NO_FILTERS, type RequestFilters } from "@/components/brick/core/requests";
import { FilterPanel } from "@/components/brick/filter-panel";`,
    data: { groups: ["FilterGroup[]", "core/requests"] },
    body: (props) => {
      const [attribute = ""] = /first=\{\{.*?\}\}/.exec(props) ?? [];
      const first = attribute
        ? '{ ...NO_FILTERS, outcome: ["server"] }'
        : "NO_FILTERS";
      return `const [filters, setFilters] = useState<RequestFilters>(${first});
return <FilterPanel ${props.replace(attribute, "")} filters={filters} onFiltersChange={setFilters} />`;
    },
  },
});
