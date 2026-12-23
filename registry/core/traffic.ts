import { formatCount } from "./format";
import {
  bucketText,
  bucketTotal,
  scaleTop,
  spanText,
  windowIndexes,
  type ChosenWindow,
  type Outcome,
  type TrafficBucket,
} from "./requests";

/** From the top of a bar to its foot. */
export const STACK = ["running", "server", "client", "ok"] as const;

/** The outcomes to explain. Running is there when something runs. */
export const legendOf = (buckets: readonly TrafficBucket[]): Outcome[] => [
  "ok",
  "client",
  "server",
  ...(buckets.some((each) => each.running > 0) ? (["running"] as const) : []),
];

/** From this many buckets on, there is no room between the bars. */
export const DENSE = 96;

/** What a chart says about its buckets and the window in them. */
export function readTraffic(
  buckets: readonly TrafficBucket[],
  bucketMs: number,
  window: ChosenWindow | null,
) {
  const count = buckets.length;
  const axisMs = count * bucketMs;
  const first = buckets[0]?.at ?? 0;
  const [start, end] = windowIndexes(buckets, bucketMs, window);
  const inside = buckets.slice(start, end);
  const missing = inside.filter((each) => each.missing).length;
  const outside = window !== null && start === end;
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
    count,
    axisMs,
    /** When the first bucket starts, and when the last one ends. */
    first,
    last: first + axisMs,
    /** The window as indexes, the end not included. */
    start,
    end,
    outside,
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
export type Traffic = ReturnType<typeof readTraffic>;

export type WindowEdge = "start" | "end";
export const EDGE_LABEL: Record<WindowEdge, string> = {
  start: "Start of the window",
  end: "End of the window",
};

/** What an edge says when it has the focus. `time` writes a moment. */
export function edgeText(
  edge: WindowEdge,
  buckets: readonly TrafficBucket[],
  bucketMs: number,
  { start, end }: Pick<Traffic, "start" | "end">,
  time: (at: number) => string,
): string {
  const bucket = buckets[edge === "start" ? start : end - 1];
  if (!bucket) return "Outside of the chart";
  const at = edge === "start" ? bucket.at : bucket.at + bucketMs;
  return `${time(at)}, next to it ${bucketText(bucket)}`;
}

// Choosing a window. Places are in buckets from the left.

/** A press on the chart, until it is let go. */
export type WindowDrag = {
  /** Where the drag holds on. */
  readonly from: number;
  /** It holds an edge, and not the bars. */
  readonly grabbed: boolean;
  /** It has chosen something, so cancelling it has something to take back. */
  readonly moved: boolean;
  /** The window to go back to when the drag is cancelled. */
  readonly before: ChosenWindow | null;
};

/** How far a press moves before it is a drag. */
const DRAG = 0.6;

/** Where a pointer is, from the box of the bars. */
export const placeIn = (
  box: { left: number; width: number },
  x: number,
  count: number,
): number => Math.min(count, Math.max(0, ((x - box.left) / box.width) * count));

/** The bucket at a place. */
export const bucketAt = (at: number, count: number): number =>
  Math.min(count - 1, Math.floor(at));

export const startDrag = (
  at: number,
  edge: WindowEdge | null,
  { start, end }: Pick<Traffic, "start" | "end">,
  before: ChosenWindow | null,
): WindowDrag => ({
  // An edge moves on its own, so the drag holds on to the other one.
  from: edge === null ? at : edge === "start" ? end : start,
  grabbed: edge !== null,
  moved: false,
  before,
});

/** The drag at another place, and the buckets it chooses, or null for none yet. */
export function moveDrag(
  drag: WindowDrag,
  at: number,
): { drag: WindowDrag; chosen: [start: number, end: number] | null } {
  const { from } = drag;
  if (drag.grabbed) {
    const edge = Math.round(at);
    if (edge === from) return { drag, chosen: null };
    return {
      drag: drag.moved ? drag : { ...drag, moved: true },
      chosen: [Math.min(edge, from), Math.max(edge, from)],
    };
  }
  if (!drag.moved && Math.abs(at - from) <= DRAG) return { drag, chosen: null };
  return {
    drag: drag.moved ? drag : { ...drag, moved: true },
    chosen: [Math.floor(Math.min(at, from)), Math.ceil(Math.max(at, from))],
  };
}

/** The bucket to read out after a press that was no mouse. A second tap on it puts it away. */
export function tapped(
  drag: WindowDrag | null,
  bucket: number,
  active: number | null,
): number | null {
  return drag?.moved || drag?.grabbed || bucket === active ? null : bucket;
}

/** Moves an edge with a key. Null for a key that does not move it. */
export function moveEdge(
  key: string,
  edge: WindowEdge,
  { start, end, count }: Pick<Traffic, "start" | "end" | "count">,
): { chosen: [start: number, end: number]; active: number } | null {
  const page = Math.max(1, Math.round(count / 8));
  const by = new Map([
    ["ArrowLeft", -1],
    ["ArrowDown", -1],
    ["ArrowRight", 1],
    ["ArrowUp", 1],
    ["PageDown", -page],
    ["PageUp", page],
    ["Home", -count],
    ["End", count],
  ]).get(key);
  if (by === undefined) return null;
  if (edge === "start") {
    const next = Math.max(0, Math.min(end - 1, start + by));
    return { chosen: [next, Math.max(end, next + 1)], active: next };
  }
  const next = Math.max(start + 1, Math.min(count, end + by));
  return { chosen: [start, next], active: next - 1 };
}

/** True when a window is not the one there is, so it is worth reporting. */
export const isOther = (
  next: ChosenWindow | null,
  window: ChosenWindow | null,
): boolean => next?.from !== window?.from || next?.to !== window?.to;
