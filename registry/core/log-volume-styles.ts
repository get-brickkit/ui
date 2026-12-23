import { CALM } from "./chart-styles";
import type { LogLevel } from "./logs";
import { cx, FOCUS, panelClass, skeletonClass } from "./styles";

export const volumeClass = {
  root: cx(panelClass, "@container pt-6 pb-3"),
  head: "flex flex-wrap items-center gap-x-6 gap-y-4 px-4 @3xl:px-8",
  levels: "flex w-full flex-wrap gap-y-2 @3xl:w-auto",
  /** As wide with three digits as with four, so nothing moves when it counts on. */
  level: cx(
    FOCUS,
    "group/level flex shrink-0 grow basis-[45%] cursor-pointer @md:min-w-34 @md:grow-0 @md:basis-auto disabled:cursor-default items-baseline gap-2 py-0.5 text-left text-[0.8125rem] leading-5 text-muted-foreground hover:text-foreground pointer-coarse:py-1.5",
  ),
  swatch: "size-2.25 shrink-0 self-center",
  /** A level that is off is an outline. */
  off: "border border-muted-foreground",
  count:
    "text-[1.3125rem] leading-7 font-medium tracking-[-0.03em] text-foreground tabular-nums group-aria-[pressed=false]/level:text-muted-foreground",
  actions:
    "min-w-0 overflow-x-auto empty:hidden [scrollbar-width:none] @max-3xl:w-full @3xl:ml-auto",
  plot: "mx-4 mt-5 h-23 @3xl:mx-8 @3xl:h-30",
  axis: "flex min-h-10 items-center justify-between gap-3 px-4 pt-1 text-xs whitespace-nowrap text-muted-foreground tabular-nums @3xl:px-8",
  /** A window says two times itself, and a phone has no room for four. */
  besideWindow: "@max-md:hidden",
  middle: "flex items-center gap-2",
  end: "text-right",
  loading: cx(skeletonClass, "h-7 w-24"),
};

/** Too small for a texture. */
export const LEVEL_SWATCH: Record<LogLevel, string> = {
  error: "bg-destructive",
  warn: "bg-brick-waiting",
  info: "bg-foreground/85",
  debug: "bg-foreground/40",
};
export const LEVEL_BAR: Record<LogLevel, string> = {
  error: "bg-destructive",
  warn: "bg-brick-waiting",
  info: CALM,
  debug: cx(CALM, "opacity-45"),
};
