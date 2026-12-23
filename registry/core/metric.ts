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
