import { formatCount } from "./format";
import {
  bucketTotal,
  scaleTop,
  type Outcome,
  type TrafficBucket,
} from "./requests";
import { readWindow, spanText, type ChosenWindow } from "./window";

/** From the top of a bar to its foot. */
export const STACK = ["running", "server", "client", "ok"] as const;

/** The outcomes to explain. Running is there when something runs. */
export const legendOf = (buckets: readonly TrafficBucket[]): Outcome[] => [
  "ok",
  "client",
  "server",
  ...(buckets.some((each) => each.running > 0) ? (["running"] as const) : []),
];

/** What a chart says about its buckets and the window in them. */
export function readTraffic(
  buckets: readonly TrafficBucket[],
  bucketMs: number,
  window: ChosenWindow | null,
) {
  const view = readWindow(buckets, bucketMs, window);
  const { axisMs, first, start, end, outside } = view;
  const inside = buckets.slice(start, end);
  const missing = inside.filter((each) => each.missing).length;
  const cut =
    window !== null && (window.from < first || window.to > first + axisMs);
  // The chart cannot count a part of a bucket.
  const uneven =
    window !== null &&
    [window.from, window.to].some((at) => (at - first) % bucketMs !== 0);
  const covers = outside
    ? "this window is not on the chart"
    : cut
      ? "in the part of this window that is on the chart"
      : uneven
        ? "in the whole bars of this window"
        : window
          ? "in this window"
          : `in ${spanText(axisMs)}`;
  return {
    ...view,
    top: scaleTop(buckets),
    total: outside
      ? "–"
      : formatCount(inside.reduce((sum, each) => sum + bucketTotal(each), 0)),
    caption:
      missing > 0
        ? `${covers}, with ${spanText(missing * bucketMs)} not fully recorded`
        : covers,
    empty: buckets.every((each) => !each.missing && bucketTotal(each) === 0),
  };
}
