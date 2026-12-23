import { useState } from "react";
import type { TrafficBucket } from "../registry/core/requests";
import type { ChosenWindow } from "../registry/core/window";
import { TrafficChart } from "../registry/react/traffic-chart";
import { defineExample } from "./define";
import { AT, BUCKETS, MINUTE } from "./requests";

type Props = {
  buckets: TrafficBucket[];
  bucketMs: number;
  live?: boolean;
  firstWindow?: ChosenWindow;
  loading?: boolean;
  error?: string;
};

function View({ firstWindow, ...props }: Props) {
  const [window, setWindow] = useState<ChosenWindow | null>(
    firstWindow ?? null,
  );
  return <TrafficChart {...props} window={window} onWindowChange={setWindow} />;
}

const quiet = BUCKETS.map((each) => ({ ...each, ok: 0, client: 0, server: 0 }));

export default defineExample<Props>({
  states: [
    {
      id: "live",
      title: "Live",
      meaning: "What worked is a texture. What failed is solid.",
      cause: "`buckets` has counts, and `live` is set",
      props: { buckets: BUCKETS, bucketMs: MINUTE, live: true },
      shows: ["811", "in 18 minutes", "Drag to zoom in", "now"],
      hides: ["Back to live"],
    },
    {
      id: "window",
      title: "Window chosen",
      meaning:
        "The number counts the window, and the chart holds still until you go back.",
      cause: "You drag across the bars, or move an edge with the arrow keys",
      props: {
        buckets: BUCKETS,
        bucketMs: MINUTE,
        live: true,
        firstWindow: { from: AT - 9 * MINUTE, to: AT - 5 * MINUTE },
      },
      shows: ["174", "in this window", "held"],
      buttons: ["Back to live"],
    },
    {
      id: "partly-outside",
      title: "Window partly outside",
      meaning: "The number counts what the chart has, and says so.",
      cause: "`window` starts before the first bucket",
      props: {
        buckets: BUCKETS,
        bucketMs: MINUTE,
        firstWindow: { from: AT - 30 * MINUTE, to: AT - 15 * MINUTE },
      },
      shows: ["129", "in the part of this window that is on the chart"],
      buttons: ["Show all of it"],
    },
    {
      id: "outside",
      title: "Window outside",
      meaning: "There is nothing to count, which is not the same as zero.",
      cause: "`window` ends before the first bucket",
      props: {
        buckets: BUCKETS,
        bucketMs: MINUTE,
        firstWindow: { from: AT - 60 * MINUTE, to: AT - 50 * MINUTE },
      },
      shows: ["–", "this window is not on the chart"],
      buttons: ["Show all of it"],
    },
    {
      id: "gap",
      title: "Not recorded",
      meaning:
        "Nobody counted during this time, so it is hatched and not drawn as zero.",
      cause: "A bucket has `missing`. `bucketRequests` sets it from `gaps`",
      props: {
        buckets: BUCKETS.map((each, index) =>
          index > 3 && index < 7
            ? {
                ...each,
                ok: index === 4 ? 12 : 0,
                client: 0,
                server: 0,
                missing: true,
              }
            : each,
        ),
        bucketMs: MINUTE,
        live: true,
      },
      shows: ["with 3 minutes not fully recorded"],
    },
    {
      id: "running",
      title: "Still running",
      meaning: "Requests without an answer yet are outlined, not failed.",
      cause: "A bucket has `running`",
      props: {
        buckets: BUCKETS.map((each, index) =>
          index > 15 ? { ...each, ok: 24, running: 18 } : each,
        ),
        bucketMs: MINUTE,
        live: true,
      },
      shows: ["Running"],
    },
    {
      id: "empty",
      title: "No requests",
      meaning: "It was recorded, and nothing came in.",
      cause: "Every count is 0",
      props: { buckets: quiet, bucketMs: MINUTE, live: true },
      shows: ["No requests in this time"],
    },
    {
      id: "loading",
      title: "Loading",
      meaning: "The counts are not here yet.",
      cause: "`loading` is set",
      props: { buckets: [], bucketMs: MINUTE, loading: true },
      shows: ["Loading the traffic"],
    },
    {
      id: "error",
      title: "Failed to load",
      meaning: "The counts could not be read.",
      cause: "`error` is set",
      props: {
        buckets: [],
        bucketMs: MINUTE,
        error: "The server answered 500.",
      },
      shows: ["Could not load the traffic", "The server answered 500."],
    },
  ],
  View,
  code: {
    imports: `import { useState } from "react";
import type { ChosenWindow } from "@/components/brick/core/window";
import { TrafficChart } from "@/components/brick/traffic-chart";`,
    data: { buckets: ["TrafficBucket[]", "core/requests"] },
    body: (props) => {
      const [attribute = "", first = "null"] =
        /firstWindow=\{(\{.*?\})\}/.exec(props) ?? [];
      return `const [window, setWindow] = useState<ChosenWindow | null>(${first});
return <TrafficChart ${props.replace(attribute, "")} window={window} onWindowChange={setWindow} />`;
    },
  },
});
