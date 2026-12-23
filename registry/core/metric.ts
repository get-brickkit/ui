import { formatCount, formatLatency, formatRate } from "./format";
import { cx, panelClass, skeletonClass } from "./styles";

/** How a number reads: `12,400`, `640ms` or `1.3%`. A rate is from 0 to 1. */
export type MetricUnit = "count" | "duration" | "rate";

const FORMAT: Record<MetricUnit, (value: number) => string> = {
  count: (value) => formatCount(Math.round(value * 10) / 10),
  duration: formatLatency,
  rate: formatRate,
};
export const formatMetric = (value: number, unit: MetricUnit): string =>
  FORMAT[unit](value);

/** The size that a history is drawn in. The picture stretches to its box. */
export const PLOT = { width: 100, height: 34 };
const HIGHEST = 2;
const LOWEST = 32;

/** A stretch of the history without a hole in it. */
export type HistoryPiece = {
  /** The line, as an SVG path. */
  line: string;
  /** The space under it, as a CSS shape. */
  area: string;
};

/** Draws a history from zero up. A null is a hole, and not a zero. */
export function historyPieces(
  values: ReadonlyArray<number | null>,
): HistoryPiece[] {
  const top = values.reduce<number>((max, each) => Math.max(max, each ?? 0), 0);
  const step = values.length > 1 ? PLOT.width / (values.length - 1) : 0;
  const yOf = (value: number) =>
    top === 0 ? LOWEST : LOWEST - (value / top) * (LOWEST - HIGHEST);
  const runs: Array<Array<[x: number, y: number]>> = [];
  let run: Array<[x: number, y: number]> | null = null;
  for (const [index, value] of values.entries()) {
    if (value === null) {
      run = null;
      continue;
    }
    if (!run) runs.push((run = []));
    run.push([index * step, yOf(value)]);
  }
  const round = (value: number) => Math.round(value * 100) / 100;
  return runs.map((points) => {
    // One value alone has no line, so it gets a short one.
    if (points.length === 1) {
      const [x, y] = points[0]!;
      const half = (step || PLOT.width) / 2;
      points = [
        [Math.max(0, x - half), y],
        [Math.min(PLOT.width, x + half), y],
      ];
    }
    const corners = [
      [points[0]![0], PLOT.height] as const,
      ...points,
      [points.at(-1)![0], PLOT.height] as const,
    ];
    return {
      line: points
        .map(([x, y], index) => `${index ? "L" : "M"}${round(x)} ${round(y)}`)
        .join(""),
      area: `polygon(${corners
        .map(
          ([x, y]) =>
            `${round((x / PLOT.width) * 100)}% ${round((y / PLOT.height) * 100)}%`,
        )
        .join(", ")})`,
    };
  });
}

/** The history in words, or null when there is none to speak of. */
export function historyText(
  history: ReadonlyArray<number | null>,
  unit: MetricUnit,
): string | null {
  const known = history.filter((each) => each !== null);
  if (known.length < 2) return null;
  return `Before that it was between ${formatMetric(Math.min(...known), unit)} and ${formatMetric(Math.max(...known), unit)}.`;
}

export type MetricTone = "neutral" | "bad";

export const metricClass = {
  root: cx(panelClass, "flex min-h-47.5 flex-col gap-2.5 px-4 py-5 sm:px-6"),
  note: "min-w-0 text-xs text-muted-foreground [overflow-wrap:anywhere]",
  plot: "relative h-14",
  line: "absolute inset-0 size-full overflow-visible fill-none stroke-current stroke-[1.5]",
  area: "absolute inset-0",
  /** Without a texture it fades out under the line. */
  shade:
    "size-full in-data-[dither=off]:[mask:linear-gradient(rgb(0_0_0/0.45),transparent)]!",
  tone: {
    neutral: "text-foreground/85",
    bad: "text-destructive",
  } satisfies Record<MetricTone, string>,
  value:
    "mt-auto text-[2.75rem] leading-[1.05] font-medium tracking-[-0.04em] tabular-nums [overflow-wrap:anywhere]",
  error: "mt-auto text-[0.8125rem] text-destructive [overflow-wrap:anywhere]",
  loadingValue: cx(skeletonClass, "mt-auto h-11.5 w-28"),
  loadingPlot: cx(skeletonClass, "h-14 opacity-60"),
};
