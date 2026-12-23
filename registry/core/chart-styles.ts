import { cx, FOCUS_INSIDE, skeletonClass, SOLID, SOLID_FAINT } from "./styles";

/** From this many buckets on, there is no room between the bars. */
export const DENSE = 96;
/** From this many on, there is little of it on a phone. */
export const MANY = 48;

/** Bars over time, and the window somebody chooses in them. */
export const plotClass = {
  /**
   * The browser keeps what goes up and down, to scroll the page, and the chart
   * gets what goes sideways.
   */
  root: "relative cursor-crosshair touch-pan-y select-none",
  still: "cursor-default",
  /** Out of the flow, so the bars have a height to be a share of. */
  bars: "absolute inset-0 flex gap-0.5 data-dense:gap-0 @max-md:data-many:gap-px @md:gap-[3px]",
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
  loading: cx(skeletonClass, "absolute inset-0"),
  /** The line of words under a chart. */
  axis: "flex min-h-8 items-center justify-between gap-3 pt-2 text-xs whitespace-nowrap text-muted-foreground tabular-nums",
};

const SMOOTH =
  "in-data-[dither=off]:bg-transparent in-data-[dither=off]:bg-linear-to-b in-data-[dither=off]:from-foreground/60 in-data-[dither=off]:to-foreground/10";

/**
 * What works is a texture, and what failed is solid, so the eye goes there.
 * The texture is a mask that the chart sets once, for all of its bars. Each
 * bar has a line at its top.
 */
export const CALM = cx(
  SOLID,
  SMOOTH,
  "border-t-2 border-foreground/85 bg-foreground/85 [mask-image:linear-gradient(#000,#000),var(--calm-image)] [mask-position:left_top,var(--calm-position)] [mask-repeat:no-repeat,var(--calm-repeat)] [mask-size:100%_2px,var(--calm-size)]",
);
/** The same for the space under a line, which has a line of its own. */
export const CALM_AREA = cx(
  SOLID,
  SMOOTH,
  "bg-foreground/85 [mask-image:var(--calm-image)] [mask-position:var(--calm-position)] [mask-repeat:var(--calm-repeat)] [mask-size:var(--calm-size)]",
);
