import type { TraceSpan } from "../registry/core/spans";
import { TraceWaterfall } from "../registry/react/trace-waterfall";
import { defineExample } from "./define";
import { AT, SPANS } from "./requests";

type Props = {
  spans: TraceSpan[];
  label?: string;
  defaultSpanId?: string;
  now?: number;
  loading?: boolean;
  error?: string;
};

const label = "POST /api/orders";

export default defineExample<Props>({
  states: [
    {
      id: "failed",
      title: "Finished",
      meaning:
        "A bar is solid where the span works, and a texture where it waits for what it started.",
      cause: "Every span has a `durationMs`",
      props: { spans: SPANS, label },
      shows: ["orders.place", "select stock", "88ms", "Waiting", "Failed"],
    },
    {
      id: "open",
      title: "Span open",
      meaning: "Its error, its stack and its attributes.",
      cause: "You press a span, or press Enter on it",
      props: { spans: SPANS, label, defaultSpanId: "d" },
      shows: ["Outgoing call", "PaymentTimeout", "Stack", "http.timeout"],
      buttons: ["Hide", "Copy attributes"],
    },
    {
      id: "running",
      title: "Still running",
      meaning: "The bar grows and fades out where it is now.",
      cause: "A span has null for `durationMs`",
      props: {
        spans: SPANS.map((span) => {
          const { error, ...running } = { ...span, durationMs: null };
          return error ? running : span;
        }),
        label,
        now: AT - 8_100,
      },
      shows: ["900ms so far"],
      hides: ["Failed"],
    },
    {
      id: "orphan",
      title: "Parent missing",
      meaning:
        "The span that started this one has not arrived, so it stands on the first level with a mark.",
      cause: "`parentId` names a span that is not in `spans`",
      props: { spans: SPANS.filter((span) => span.id !== "b"), label },
      shows: ["Its parent is missing", "select stock"],
    },
    {
      id: "empty",
      title: "No spans",
      meaning: "Nothing was traced.",
      cause: "`spans` is empty",
      props: { spans: [], label },
      shows: ["No spans"],
    },
    {
      id: "loading",
      title: "Loading",
      meaning: "The spans are not here yet.",
      cause: "`loading` is set",
      props: { spans: [], label, loading: true },
      shows: ["Loading the trace"],
    },
    {
      id: "error",
      title: "Failed to load",
      meaning: "The spans could not be read.",
      cause: "`error` is set",
      props: { spans: [], label, error: "The server answered 500." },
      shows: ["Could not load the trace"],
    },
  ],
  View: (props) => <TraceWaterfall {...props} />,
  code: {
    imports:
      'import { TraceWaterfall } from "@/components/brick/trace-waterfall";',
    data: { spans: ["TraceSpan[]", "core/spans"] },
    body: (props) => `return <TraceWaterfall ${props} />`,
  },
});
