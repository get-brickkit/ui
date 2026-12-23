import { CALM } from "./chart-styles";
import type { Outcome } from "./requests";
import { cx, panelClass, skeletonClass } from "./styles";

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
  /** Over what is left of the height. */
  plot: "mt-4.5 min-h-45 flex-1",
  readout: "min-w-0 truncate",
};

export const OUTCOME_BAR: Record<Outcome, string> = {
  ok: CALM,
  client: "bg-brick-waiting",
  server: "bg-destructive",
  running: "border border-foreground/60",
};
