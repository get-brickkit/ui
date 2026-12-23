import { useState } from "react";
import type { LogBucket, LogLevel } from "../registry/core/logs";
import type { ChosenWindow } from "../registry/core/window";
import { LogVolume } from "../registry/react/log-volume";
import { defineExample } from "./define";
import { LOG_BUCKETS } from "./logs";
import { AT, MINUTE } from "./requests";

type Props = {
  buckets: LogBucket[];
  bucketMs: number;
  live?: boolean;
  firstHidden?: LogLevel[];
  firstWindow?: ChosenWindow;
  loading?: boolean;
  error?: string;
};

const nothing = () => {};

function View({ firstHidden = ["debug"], firstWindow, ...props }: Props) {
  const [hidden, setHidden] = useState<LogLevel[]>(firstHidden);
  const [window, setWindow] = useState<ChosenWindow | null>(
    firstWindow ?? null,
  );
  return (
    <LogVolume
      {...props}
      hidden={hidden}
      onHiddenChange={setHidden}
      window={window}
      onWindowChange={setWindow}
      onRetry={props.error ? nothing : undefined}
    />
  );
}

export default defineExample<Props>({
  states: [
    {
      id: "live",
      title: "Live",
      meaning:
        "Errors and warnings are solid, and what works is a texture. Debug is off, and still counted.",
      cause: "`buckets` has counts, and `live` is set",
      props: { buckets: LOG_BUCKETS, bucketMs: MINUTE, live: true },
      shows: ["109", "Error", "69", "Warning", "577", "186", "now"],
      hides: ["Show all of it"],
    },
    {
      id: "window",
      title: "Window chosen",
      meaning: "The levels count the window, and the chart holds still.",
      cause: "You drag across the bars, or move an edge with the arrow keys",
      props: {
        buckets: LOG_BUCKETS,
        bucketMs: MINUTE,
        live: true,
        firstWindow: { from: AT - 9 * MINUTE, to: AT - 5 * MINUTE },
      },
      shows: ["105", "60", "24"],
      buttons: ["Show all of it"],
    },
    {
      id: "only-errors",
      title: "Only errors",
      meaning: "The levels that are off have an outline, and no bars.",
      cause: "`hidden` has the other levels",
      props: {
        buckets: LOG_BUCKETS,
        bucketMs: MINUTE,
        live: true,
        firstHidden: ["warn", "info", "debug"],
      },
      shows: ["109", "Drag to choose a time"],
    },
    {
      id: "gap",
      title: "Not recorded",
      meaning:
        "Nobody received lines during this time, so it is hatched and not drawn as zero.",
      cause: "A bucket has `missing`. `bucketLines` sets it from `gaps`",
      props: {
        buckets: LOG_BUCKETS.map((each, index) =>
          index > 3 && index < 7
            ? {
                ...each,
                error: 0,
                warn: 0,
                info: index === 4 ? 12 : 0,
                debug: 0,
                missing: true,
              }
            : each,
        ),
        bucketMs: MINUTE,
        live: true,
      },
      shows: ["Error", "now"],
    },
    {
      id: "empty",
      title: "No lines",
      meaning: "It was recorded, and nobody said anything.",
      cause: "Every count is 0",
      props: {
        buckets: LOG_BUCKETS.map((each) => ({
          ...each,
          error: 0,
          warn: 0,
          info: 0,
          debug: 0,
        })),
        bucketMs: MINUTE,
        live: true,
      },
      shows: ["No lines in this time"],
    },
    {
      id: "loading",
      title: "Loading",
      meaning: "The counts are not here yet.",
      cause: "`loading` is set",
      props: { buckets: [], bucketMs: MINUTE, loading: true },
      shows: ["Counting the lines"],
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
      shows: ["Could not count the lines", "The server answered 500."],
      buttons: ["Try again"],
    },
  ],
  View,
  code: {
    imports: `import { useState } from "react";
import type { LogLevel } from "@/components/brick/core/logs";
import type { ChosenWindow } from "@/components/brick/core/window";
import { LogVolume } from "@/components/brick/log-volume";`,
    data: { buckets: ["LogBucket[]", "core/logs"] },
    body: (props) => {
      const [levels = "", hidden = '["debug"]'] =
        /firstHidden=\{(\[.*?\])\}/.exec(props) ?? [];
      const [attribute = "", first = "null"] =
        /firstWindow=\{(\{.*?\})\}/.exec(props) ?? [];
      return `const [hidden, setHidden] = useState<LogLevel[]>(${hidden});
const [window, setWindow] = useState<ChosenWindow | null>(${first});
return <LogVolume ${props.replace(levels, "").replace(attribute, "")}${/ error=/.test(props) ? " onRetry={() => {}}" : ""} hidden={hidden} onHiddenChange={setHidden} window={window} onWindowChange={setWindow} />`;
    },
  },
});
