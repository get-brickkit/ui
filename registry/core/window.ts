import { formatCount, formatLatency } from "./format";

/*
 * A window of time on a chart of buckets: which time the chart shows, and how
 * somebody chooses a part of it with a pointer, a finger or the keys.
 */

/** From a moment up to, and without, another one. Epoch milliseconds. */
export type TimeWindow = { from: number; to: number };

/** A window somebody chose in a chart. */
export type ChosenWindow = TimeWindow & {
  /** What the chart showed then. `chartRange` keeps it there until the window is cleared. */
  within?: TimeWindow;
};

/** What every chart over time is made of. */
export type TimeBucket = {
  /** When it starts. Epoch milliseconds. */
  readonly at: number;
  /** Part of this time was not recorded, so the counts are too low. */
  readonly missing: boolean;
};

/** The last `count` buckets, on whole multiples of `bucketMs`, with `now` in the last. */
export function lastBuckets(
  now: number,
  bucketMs: number,
  count: number,
): TimeWindow {
  const to = (Math.floor(now / bucketMs) + 1) * bucketMs;
  return { from: to - bucketMs * count, to };
}

/**
 * What a chart of `count` buckets shows. It moves on with `now`, and holds
 * still while a window is chosen, so the window cannot slide out of it.
 */
export function chartRange(
  now: number,
  bucketMs: number,
  count: number,
  window: ChosenWindow | null = null,
): TimeWindow {
  const live = lastBuckets(now, bucketMs, count);
  if (window === null) return live;
  if (window.within) return window.within;
  // It came from somewhere else, like an address, so the chart ends with it.
  const to = Math.min(live.to, Math.ceil(window.to / bucketMs) * bucketMs);
  return { from: to - bucketMs * count, to };
}

/**
 * A window from somewhere else, like an address, made as wide as the buckets it
 * touches. The chart counts whole buckets and the filters exact times, so both
 * count the same requests in it.
 */
export const wholeWindow = (
  { from, to }: TimeWindow,
  bucketMs: number,
): ChosenWindow => ({
  from: Math.floor(from / bucketMs) * bucketMs,
  to: Math.ceil(to / bucketMs) * bucketMs,
});

/** The buckets of a window as indexes, the second one not included. */
export function windowIndexes(
  buckets: readonly TimeBucket[],
  bucketMs: number,
  window: TimeWindow | null,
): [start: number, end: number] {
  const from = buckets[0]?.at ?? 0;
  if (window === null) return [0, buckets.length];
  const index = (at: number, round: (value: number) => number) =>
    Math.min(buckets.length, Math.max(0, round((at - from) / bucketMs)));
  return [index(window.from, Math.floor), index(window.to, Math.ceil)];
}

/** The window over these buckets, or null when it is all of them or none. */
export function windowOf(
  buckets: readonly TimeBucket[],
  bucketMs: number,
  start: number,
  end: number,
): ChosenWindow | null {
  if (end <= start || (start <= 0 && end >= buckets.length)) return null;
  const from = buckets[0]!.at;
  return {
    from: from + start * bucketMs,
    to: from + end * bucketMs,
    within: { from, to: from + buckets.length * bucketMs },
  };
}

/** What a chart knows about its buckets and the window in them. */
export function readWindow(
  buckets: readonly TimeBucket[],
  bucketMs: number,
  window: TimeWindow | null,
) {
  const count = buckets.length;
  const axisMs = count * bucketMs;
  const first = buckets[0]?.at ?? 0;
  const [start, end] = windowIndexes(buckets, bucketMs, window);
  return {
    count,
    axisMs,
    /** When the first bucket starts, and when the last one ends. */
    first,
    last: first + axisMs,
    /** The window as indexes, the end not included. */
    start,
    end,
    /** The window is not on the chart. */
    outside: window !== null && start === end,
  };
}
export type WindowView = ReturnType<typeof readWindow>;

/** `12 minutes`, for a length of time that is a round number of something. */
export function spanText(ms: number): string {
  for (const [size, unit] of [
    [86_400_000, "day"],
    [3_600_000, "hour"],
    [60_000, "minute"],
    [1000, "second"],
  ] as const) {
    if (ms >= size) {
      const count = Math.round((ms / size) * 10) / 10;
      return `${formatCount(count)} ${unit}${count === 1 ? "" : "s"}`;
    }
  }
  return formatLatency(ms);
}

export type WindowEdge = "start" | "end";
export const EDGE_LABEL: Record<WindowEdge, string> = {
  start: "Start of the window",
  end: "End of the window",
};

/** What an edge says when it has the focus. `time` writes a moment, and `textOf` a bucket. */
export function edgeText<Bucket extends TimeBucket>(
  edge: WindowEdge,
  buckets: readonly Bucket[],
  bucketMs: number,
  { start, end }: Pick<WindowView, "start" | "end">,
  time: (at: number) => string,
  textOf: (bucket: Bucket) => string,
): string {
  const bucket = buckets[edge === "start" ? start : end - 1];
  if (!bucket) return "Outside of the chart";
  const at = edge === "start" ? bucket.at : bucket.at + bucketMs;
  return `${time(at)}, next to it ${textOf(bucket)}`;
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
  { start, end }: Pick<WindowView, "start" | "end">,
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
  { start, end, count }: Pick<WindowView, "start" | "end" | "count">,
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

// All of it together: what somebody does on a chart, and what comes of it.

export type PlotState<Bucket> = {
  /** The bucket to read out. */
  readonly active: number | null;
  /** The buckets that were there when the press began. They stay until it ends. */
  readonly pressed: readonly Bucket[] | null;
  readonly drag: WindowDrag | null;
};
export const PLOT_AT_REST = { active: null, pressed: null, drag: null };

/** What a pointer does on the bars. `at` is where, in buckets from the left. */
export type PlotGesture = {
  readonly type: "down" | "move" | "up" | "cancel" | "leave";
  readonly at: number;
  readonly mouse: boolean;
  readonly edge: WindowEdge | null;
};
export type PlotInput =
  | PlotGesture
  | { readonly type: "key"; readonly edge: WindowEdge; readonly key: string }
  | { readonly type: "focus"; readonly edge: WindowEdge }
  | { readonly type: "blur" };

export type PlotChart<Bucket> = {
  readonly buckets: readonly Bucket[];
  readonly bucketMs: number;
  readonly window: ChosenWindow | null;
};

/**
 * What comes next on a chart, and the window to ask for when there is one.
 * Null when it is nothing, like a key that does not move an edge.
 */
export function followPlot<Bucket extends TimeBucket>(
  state: PlotState<Bucket>,
  input: PlotInput,
  chart: PlotChart<Bucket>,
): { state: PlotState<Bucket>; asked?: ChosenWindow | null } | null {
  const { bucketMs, window } = chart;
  const buckets = state.pressed ?? chart.buckets;
  const view = readWindow(buckets, bucketMs, window);
  const choose = (chosen: readonly [start: number, end: number] | null) => {
    const next = chosen && windowOf(buckets, bucketMs, ...chosen);
    return chosen && isOther(next, window) ? { asked: next } : {};
  };
  const { active, drag } = state;
  switch (input.type) {
    case "down":
      return {
        state: {
          active,
          pressed: chart.buckets,
          drag: startDrag(input.at, input.edge, view, window),
        },
      };
    case "move": {
      const next =
        input.mouse || drag ? bucketAt(input.at, view.count) : active;
      if (!drag) return { state: { ...state, active: next } };
      const moved = moveDrag(drag, input.at);
      return {
        state: { ...state, active: next, drag: moved.drag },
        ...choose(moved.chosen),
      };
    }
    case "up": {
      const here = bucketAt(input.at, view.count);
      return {
        state: {
          ...PLOT_AT_REST,
          active: input.mouse ? active : tapped(drag, here, active),
        },
      };
    }
    case "cancel":
      // The finger went on to scroll the page.
      return {
        state: PLOT_AT_REST,
        ...(drag?.moved ? { asked: drag.before } : {}),
      };
    case "leave":
      return input.mouse && !drag
        ? { state: { ...state, active: null } }
        : null;
    case "key": {
      const moved = moveEdge(input.key, input.edge, view);
      if (moved) {
        return {
          state: { ...state, active: moved.active },
          ...choose(moved.chosen),
        };
      }
      return input.key === "Escape" && window ? { state, asked: null } : null;
    }
    case "focus":
      return {
        state: {
          ...state,
          active: input.edge === "start" ? view.start : view.end - 1,
        },
      };
    case "blur":
      return { state: { ...state, active: null } };
  }
}
