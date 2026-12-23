import type { ApiRequest, RequestLogLine } from "../registry/core/requests";
import { RequestDetails } from "../registry/react/request-details";
import { defineExample } from "./define";
import { AT, failed, LOGS, REQUESTS, running } from "./requests";

type Props = {
  request: ApiRequest | null;
  logs?: RequestLogLine[];
  loading?: boolean;
  gone?: boolean;
  error?: string;
  now?: number;
};

export default defineExample<Props>({
  states: [
    {
      id: "failed",
      title: "Failed",
      meaning: "What happened, what went wrong and what it logged.",
      cause: "`request` has an `error`",
      props: { request: failed, logs: LOGS },
      shows: [
        "500",
        "POST /api/orders",
        "1.10s",
        "Server error: PaymentTimeout",
        "Stack trace",
        "placing order 58232",
      ],
      buttons: ["Copy the request", "Copy the trace id"],
    },
    {
      id: "succeeded",
      title: "Succeeded",
      meaning: "The same without an error.",
      cause: "`status` is under 400",
      props: { request: REQUESTS[1]!, logs: [] },
      shows: ["200", "orders.get", "It logged nothing."],
      hides: ["Stack trace"],
    },
    {
      id: "running",
      title: "Still running",
      meaning: "It has no status yet, and that is not an error.",
      cause: "`durationMs` is null",
      props: { request: running, logs: [], now: AT },
      shows: ["Running", "4s so far", "Nothing logged so far."],
      hides: ["Server error"],
    },
    {
      id: "loading",
      title: "Logs loading",
      meaning: "What the list knows shows at once. The logs follow.",
      cause: "`loading` is set",
      props: { request: failed, loading: true },
      shows: ["orders.place", "Loading the logs"],
    },
    {
      id: "gone",
      title: "No longer kept",
      meaning: "The request is too old, and its logs were deleted.",
      cause: "`gone` is set",
      props: { request: REQUESTS[4]!, gone: true },
      shows: ["/api/products", "The logs are no longer kept."],
    },
    {
      id: "none",
      title: "None chosen",
      meaning: "There is nothing to show yet.",
      cause: "`request` is null",
      props: { request: null },
      shows: ["No request chosen"],
    },
    {
      id: "error",
      title: "Failed to load",
      meaning: "The facts are right, and the logs could not be read.",
      cause: "`error` is set",
      props: { request: failed, error: "The server answered 500." },
      shows: ["Could not load the logs: The server answered 500."],
    },
  ],
  View: (props) => (
    <div className="max-w-120">
      <RequestDetails {...props} />
    </div>
  ),
  code: {
    imports:
      'import { RequestDetails } from "@/components/brick/request-details";',
    data: {
      request: ["ApiRequest", "core/requests"],
      logs: ["RequestLogLine[]", "core/requests"],
    },
    body: (props) => `return <RequestDetails ${props} />`,
  },
});
