import { useState } from "react";
import type { ApiRequest, RequestSort } from "../registry/core/requests";
import { RequestLog } from "../registry/react/request-log";
import { defineExample } from "./define";
import { AT, REQUESTS } from "./requests";

type Props = {
  requests: ApiRequest[];
  total?: number;
  /** For the state that has filters which leave nothing. */
  filtered?: boolean;
  /** For a check: nobody can choose a request. */
  fixed?: boolean;
  now?: number;
  loading?: boolean;
  error?: string;
};

const nothing = () => {};

function View({ filtered, fixed, ...props }: Props) {
  const [sort, setSort] = useState<RequestSort>("newest");
  const [selected, setSelected] = useState<string | null>("req_6");
  return (
    <RequestLog
      {...props}
      sort={sort}
      onSortChange={setSort}
      selectedId={fixed ? null : selected}
      onSelect={fixed ? undefined : setSelected}
      onClearFilters={filtered ? nothing : undefined}
      onRetry={props.error ? nothing : undefined}
      className="h-90"
    />
  );
}

export default defineExample<Props>({
  states: [
    {
      id: "live",
      title: "Live",
      meaning:
        "The newest request is on top. One still runs, and one ended without an answer.",
      cause: "`requests` has requests",
      props: { requests: REQUESTS, now: AT },
      shows: [
        "/api/exports",
        "Running",
        "reports.export4s",
        "payments took too long to answer",
        "1.10s",
        "No answer",
      ],
    },
    {
      id: "filtered",
      title: "Filtered",
      meaning: "The heading says how many there are without the filters.",
      cause: "`total` is more than the length of `requests`",
      props: {
        requests: REQUESTS.filter((each) => each.service === "orders"),
        total: 344,
        filtered: true,
      },
      shows: ["3 of 344"],
      hides: ["/api/cart"],
    },
    {
      id: "no-match",
      title: "No match",
      meaning: "There are requests, and none of them fits the filters.",
      cause: "`requests` is empty, and there are filters to clear",
      props: { requests: [], total: 344, filtered: true },
      shows: ["No requests match these filters"],
      buttons: ["Clear filters"],
    },
    {
      id: "empty",
      title: "No requests",
      meaning: "Nothing has called the API yet.",
      cause: "`requests` is empty",
      props: { requests: [] },
      shows: ["No requests yet"],
      hides: ["Clear filters"],
    },
    {
      id: "stale",
      title: "Not up to date",
      meaning: "New requests do not arrive, and the ones you have stay.",
      cause: "`error` is set and `requests` is not empty",
      props: { requests: REQUESTS, error: "the connection is lost" },
      shows: ["Not up to date: the connection is lost", "/api/orders"],
      buttons: ["Try again"],
    },
    {
      id: "loading",
      title: "Loading",
      meaning: "The requests are not here yet.",
      cause: "`loading` is set",
      props: { requests: [], loading: true },
      shows: ["Loading the requests"],
    },
    {
      id: "error",
      title: "Failed to load",
      meaning: "The requests could not be read.",
      cause: "`error` is set and `requests` is empty",
      props: { requests: [], error: "The server answered 500." },
      shows: ["Could not load the requests"],
      buttons: ["Try again"],
    },
  ],
  View,
  code: {
    imports: `import { useState } from "react";
import type { RequestSort } from "@/components/brick/core/requests";
import { RequestLog } from "@/components/brick/request-log";`,
    data: { requests: ["ApiRequest[]", "core/requests"] },
    body: (props) => `const [sort, setSort] = useState<RequestSort>("newest");
const [selected, setSelected] = useState<string | null>(null);
return <RequestLog ${props.replace(" filtered", " onClearFilters={() => {}}")}${/ error=/.test(props) ? " onRetry={() => {}}" : ""} sort={sort} onSortChange={setSort} selectedId={selected} onSelect={setSelected} />`,
  },
});
