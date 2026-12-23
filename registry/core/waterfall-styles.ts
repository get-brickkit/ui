import type { SpanKind } from "./spans";
import {
  cx,
  FOCUS_INSIDE,
  panelClass,
  skeletonClass,
  SOLID_FAINT,
} from "./styles";

/** Rows put in the page at a time. */
export const SPANS_AT_ONCE = 200;

const COLUMNS =
  "@xl:grid-cols-[minmax(0,14.875rem)_minmax(0,1fr)_3.125rem] @xl:gap-x-3";

export const waterfallClass = {
  root: cx(panelClass, "@container px-4 py-5 sm:px-6"),
  label:
    "font-mono text-xs font-normal text-muted-foreground [overflow-wrap:anywhere]",
  legend:
    "flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground @max-md:w-full",
  legendItem: "inline-flex items-center gap-1.5",
  swatch: "h-2 w-2 shrink-0",
  /** Wide enough to show that it is a texture. */
  swatchWaiting: cx(SOLID_FAINT, "h-2 w-3.5 shrink-0 bg-foreground/85"),
  tree: "mt-3.5",
  head: cx("grid", COLUMNS),
  headName: "sr-only",
  headTime: "@xl:col-start-2",
  axis: "relative h-6 font-mono text-[0.6875rem] text-muted-foreground tabular-nums",
  tick: "absolute start-(--waterfall-tick) -translate-x-1/2 first:translate-x-0",
  /** The same, on the axis, for ticks that UI SDK puts there itself. */
  ticks:
    "*:absolute *:start-(--waterfall-tick) *:-translate-x-1/2 *:first:translate-x-0",
  /** The name over the bar in a narrow place, and beside it in a wide one. */
  row: cx(
    FOCUS_INSIDE,
    "grid min-h-12 cursor-pointer grid-cols-[minmax(0,1fr)_auto] content-center items-center gap-x-3 gap-y-1.5 border-t border-border hover:bg-muted/50 data-selected:bg-muted @xl:min-h-8",
    COLUMNS,
  ),
  /** A deep span stops moving in at half of the column, so its name still fits. */
  name: cx(
    FOCUS_INSIDE,
    "flex min-w-0 items-center gap-1 font-mono text-xs ps-[min((var(--waterfall-level)-1)*0.875rem,50%)]",
  ),
  indicator:
    "-ms-1 grid size-4 shrink-0 cursor-pointer place-items-center text-muted-foreground hover:text-foreground pointer-coarse:relative pointer-coarse:before:absolute pointer-coarse:before:-inset-3 [&_svg]:size-3 [&_svg]:transition-transform data-expanded:[&_svg]:rotate-90 motion-reduce:[&_svg]:transition-none",
  leaf: "-ms-1 size-4 shrink-0",
  text: "truncate",
  mark: "shrink-0 [&_svg]:size-3.5",
  bar: cx(FOCUS_INSIDE, "relative h-3 @max-xl:order-last @max-xl:col-span-2"),
  /** A span of no time is still a mark that can be seen. */
  fill: "absolute inset-y-0 start-(--waterfall-start) w-(--waterfall-size) min-w-0.5 transition-[inset-inline-start,width] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
  /** It has not ended, so it fades out where it is now. */
  running: "[mask-image:linear-gradient(to_right,#000_60%,transparent)]",
  part: "absolute inset-y-0",
  took: cx(
    FOCUS_INSIDE,
    "text-end font-mono text-xs text-muted-foreground tabular-nums",
  ),
  details:
    "flex flex-col gap-3 border-t border-border bg-muted/40 px-3 py-3 text-xs",
  facts: "flex flex-wrap items-center gap-x-4 gap-y-1 text-muted-foreground",
  error: "border-l-2 border-destructive pl-3 text-[0.8125rem]",
  errorName: "font-medium text-destructive [overflow-wrap:anywhere]",
  errorText: "[overflow-wrap:anywhere]",
  loading: cx(skeletonClass, "h-3"),
};

export const SPAN_FILL: Record<SpanKind, string> = {
  http: "bg-foreground",
  action: "bg-foreground/65",
  db: "bg-dither-blue",
  fetch: "bg-dither-purple",
  job: "bg-brick-good",
};
export const SPAN_FAILED = "bg-destructive";
