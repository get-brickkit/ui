import type { MetricTone, MetricUnit } from "../registry/core/metric";
import { MetricCard } from "../registry/react/metric-card";
import { defineExample } from "./define";

type Props = {
  label: string;
  value: number | null;
  unit?: MetricUnit;
  history?: Array<number | null>;
  tone?: MetricTone;
  note?: string;
  loading?: boolean;
  error?: string;
};

const rate = [
  0.01, 0.02, 0.01, 0.03, 0.01, 0.02, 0.02, 0.09, 0.31, 0.42, 0.4, 0.22, 0.04,
  0.01, 0.02, 0.01,
];

export default defineExample<Props>({
  states: [
    {
      id: "rate",
      title: "Rate",
      meaning: "A share of all requests, drawn as failures.",
      cause: '`unit` is "rate" and `tone` is "bad"',
      props: {
        label: "Error rate",
        value: 0.131,
        unit: "rate",
        tone: "bad",
        history: rate,
      },
      shows: ["Error rate", "13.1%"],
    },
    {
      id: "duration",
      title: "Duration",
      meaning: "A time in milliseconds.",
      cause: '`unit` is "duration"',
      props: {
        label: "Slowest 5%",
        value: 1152,
        unit: "duration",
        history: [210, 190, 240, 205, 620, 1300, 1520, 1480, 900, 260, 220],
        note: "in 12 minutes",
      },
      shows: ["1.15s", "in 12 minutes"],
    },
    {
      id: "hole",
      title: "Hole in the history",
      meaning: "There was nothing to measure for a while.",
      cause: "`history` has a null",
      props: {
        label: "Median duration",
        value: 43,
        unit: "duration",
        history: [41, 44, 39, 47, null, null, null, 52, 45, 43, 44, 43],
      },
      shows: ["43ms"],
    },
    {
      id: "none",
      title: "No data",
      meaning: "Nothing has finished, so there is no number. It is not zero.",
      cause: "`value` is null",
      props: { label: "Error rate", value: null, unit: "rate" },
      shows: ["No data"],
      hides: ["0.0%"],
    },
    {
      id: "loading",
      title: "Loading",
      meaning: "The number is not here yet. The card has its full size.",
      cause: "`loading` is set",
      props: { label: "Error rate", value: null, loading: true },
      shows: ["Loading error rate"],
    },
    {
      id: "error",
      title: "Failed to load",
      meaning: "The number could not be read.",
      cause: "`error` is set",
      props: {
        label: "Error rate",
        value: null,
        error: "The server answered 500.",
      },
      shows: ["Could not load it: The server answered 500."],
    },
  ],
  View: (props) => (
    <div className="max-w-90">
      <MetricCard {...props} />
    </div>
  ),
  code: {
    imports: 'import { MetricCard } from "@/components/brick/metric-card";',
    data: {},
    body: (props) => `return <MetricCard ${props} />`,
  },
});
