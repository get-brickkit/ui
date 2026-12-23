import type { Outcome } from "./requests";
import {
  cx,
  FOCUS_INSIDE,
  panelClass,
  skeletonClass,
  SOLID,
  SOLID_FAINT,
} from "./styles";

export const trafficClass = {
  root: cx(panelClass, "@container flex min-h-96 flex-col px-4 py-5 sm:px-6"),
  legend:
    "flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground @max-md:order-last @max-md:w-full",
  legendItem: "inline-flex items-center gap-1.5",
  swatch: "size-2 shrink-0",
  total:
    "flex flex-wrap items-end gap-x-3.5 gap-y-2 pt-4 pb-1 text-[min(clamp(5rem,18cqw,9.5rem),88cqw/var(--length,3)/0.6)] leading-[0.85] font-medium tracking-[-0.05em] tabular-nums",
  caption:
    "pb-1 text-sm leading-tight font-normal tracking-normal text-pretty text-muted-foreground",
  totalLoading: cx(skeletonClass, "h-[0.85em] w-[2em]"),
  plotLoading: cx(skeletonClass, "absolute inset-0"),
  /**
   * The browser keeps what goes up and down, to scroll the page, and the chart
   * gets what goes sideways.
   */
  plot: "relative mt-4.5 min-h-45 flex-1 cursor-crosshair touch-pan-y select-none",
  /** Out of the flow, so the bars have a height to be a share of. */
  bars: "absolute inset-0 flex gap-0.5 data-dense:gap-0 @md:gap-[3px]",
  column:
    "flex h-full min-w-0 flex-1 flex-col justify-end gap-px data-active:bg-muted data-out:*:opacity-25",
  bar: "min-h-0.5 shrink-0 transition-[height,opacity] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] motion-reduce:transition-none",
  noData: cx(SOLID_FAINT, "size-full shrink bg-muted-foreground/40"),
  empty:
    "pointer-events-none absolute inset-0 grid place-items-center text-sm text-muted-foreground",
  window:
    "pointer-events-none absolute inset-y-0 border-x border-primary bg-primary/8",
  /** Wide enough for a finger, around a grip that is not. */
  thumb: cx(
    FOCUS_INSIDE,
    "absolute inset-y-0 w-5 -translate-x-1/2 cursor-ew-resize touch-none after:absolute after:inset-y-0 after:left-1/2 after:my-auto after:h-7 after:w-1 after:-translate-x-1/2 after:bg-primary pointer-coarse:w-11",
    "data-idle:pointer-events-none data-idle:opacity-0 data-idle:focus-visible:opacity-100",
  ),
  axis: "flex min-h-8 items-center justify-between gap-3 pt-2 text-xs whitespace-nowrap text-muted-foreground tabular-nums",
  readout: "min-w-0 truncate",
};

/**
 * What works is a texture, and what failed is solid, so the eye goes there.
 * The texture is a mask that the chart sets once, for all of its bars.
 */
const CALM = cx(
  SOLID,
  "in-data-[dither=off]:bg-transparent in-data-[dither=off]:bg-linear-to-b in-data-[dither=off]:from-foreground/60 in-data-[dither=off]:to-foreground/10",
  "border-t-2 border-foreground/85 bg-foreground/85 [mask-image:linear-gradient(#000,#000),var(--calm-image)] [mask-position:left_top,var(--calm-position)] [mask-repeat:no-repeat,var(--calm-repeat)] [mask-size:100%_2px,var(--calm-size)]",
);
export const OUTCOME_BAR: Record<Outcome, string> = {
  ok: CALM,
  client: "bg-brick-waiting",
  server: "bg-destructive",
  running: "border border-foreground/60",
};
