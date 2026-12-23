import {
  ResponseChart,
  type ResponseChartProps,
} from "../registry/react/response-chart";
import { defineExample } from "./define";
import { DOWN_POINTS, GAP_POINTS, POINTS, SINCE, STEP_MS } from "./uptime";

type Props = Omit<ResponseChartProps, "onRetry">;
const nothing = () => {};

export default defineExample<Props>({
  states: [
    {
      id: "down",
      title: "No answer",
      meaning: "The line ends where the answers did, and the outage is marked.",
      cause: "`state` is `down`, and the last points have `down`",
      props: {
        points: DOWN_POINTS,
        stepMs: STEP_MS,
        state: "down",
        since: SINCE,
        everyMs: 30_000,
      },
      shows: [
        "No answer",
        "Usual",
        "Slowest 5%",
        "30s",
        "24 hours ago",
        "There was no answer for 45 minutes.",
      ],
    },
    {
      id: "up",
      title: "Answers",
      meaning: "The number is how long the last answer took.",
      cause: "`points` has times, and `state` is `up`",
      props: { points: POINTS, stepMs: STEP_MS, everyMs: 30_000 },
      shows: ["to answer, just now", "Answers took between"],
      hides: ["No answer"],
    },
    {
      id: "gap",
      title: "Not checked for a while",
      meaning:
        "A time without checks is a gap in the line, and an outage is marked. They are not the same.",
      cause: "Some points have neither a time nor `down`",
      props: { points: GAP_POINTS, stepMs: STEP_MS, everyMs: 30_000 },
      shows: [
        "There was no answer for 45 minutes.",
        "Nobody checked for 2.8 hours.",
      ],
    },
    {
      id: "stopped",
      title: "Checks stopped",
      meaning: "Nobody knows how it is now.",
      cause: "`state` is `unknown`",
      props: {
        points: POINTS.map((point, index) =>
          index > 90 ? { ms: null } : point,
        ),
        stepMs: STEP_MS,
        state: "unknown",
        since: SINCE,
        everyMs: 30_000,
      },
      shows: ["No checks", "We cannot tell"],
      hides: ["No answer"],
    },
    {
      id: "empty",
      title: "No checks yet",
      meaning: "There is nothing to draw.",
      cause: "`points` has no times",
      props: { points: [], stepMs: STEP_MS },
      shows: ["No checks in this time"],
    },
    {
      id: "loading",
      title: "Loading",
      meaning: "The answers are not here yet.",
      cause: "`loading` is set",
      props: { points: [], stepMs: STEP_MS, loading: true },
      shows: ["Loading the response times"],
    },
    {
      id: "error",
      title: "Failed to load",
      meaning: "The answers could not be read.",
      cause: "`error` is set",
      props: {
        points: [],
        stepMs: STEP_MS,
        error: "The server answered 500.",
      },
      shows: ["Could not load the response times"],
      buttons: ["Try again"],
    },
  ],
  View: (props) => (
    <ResponseChart {...props} onRetry={props.error ? nothing : undefined} />
  ),
  code: {
    imports: `import { ResponseChart } from "@/components/brick/response-chart";`,
    data: { points: ["ResponsePoint[]", "core/uptime"] },
    body: (props) =>
      `return <ResponseChart ${props}${/ error=/.test(props) ? " onRetry={() => {}}" : ""} />;`,
  },
});
