import type { ScheduledRun } from "./jobs";
import {
  cx,
  FOCUS,
  panelClass,
  skeletonClass,
  SOLID,
  SOLID_FAINT,
} from "./styles";

export const scheduleClass = {
  root: cx(panelClass, "@container overflow-clip"),
  head: "px-4 pt-6 pb-3 text-[0.9375rem] leading-5 font-medium @sm:px-8",
  item: "border-t border-border px-4 pt-3.5 pb-4 @sm:px-8",
  line: "flex items-baseline justify-between gap-3",
  name: cx(
    FOCUS,
    "min-w-0 rounded-sm text-sm font-medium [overflow-wrap:anywhere]",
  ),
  next: "shrink-0 text-sm tabular-nums",
  late: "text-brick-waiting",
  more: "flex justify-center border-t border-border p-4",
  runs: cx(
    FOCUS,
    "mt-2 flex h-5 touch-pan-y [--dither-cell:1px] gap-[3px] pointer-coarse:relative pointer-coarse:before:absolute pointer-coarse:before:-inset-y-3 pointer-coarse:before:inset-x-0",
  ),
  run: "flex min-w-0 flex-1 items-end data-active:outline-1 data-active:outline-offset-1 data-active:outline-foreground",
  foot: "mt-1.5 flex min-h-8 items-center justify-between gap-3",
  /** Two lines have room beside the button. */
  text: "min-w-0 text-xs leading-4 tabular-nums [overflow-wrap:anywhere]",
  waiting: "border-t border-border px-4 py-5 @sm:px-8",
  loading: cx(skeletonClass, "h-5 w-full"),
};

/** Every state has a shape of its own, and not only a colour. */
export const RUN_FILL: Record<ScheduledRun["state"], string> = {
  // Without its texture it is lower than a failed one.
  done: cx(SOLID, "size-full bg-foreground/85 in-data-[dither=off]:h-3/5"),
  failed: "size-full bg-destructive",
  missed: "size-full border border-brick-waiting",
  skipped: "h-0.75 w-full bg-muted-foreground",
  running: cx(SOLID_FAINT, "size-full bg-foreground"),
};
export const RUN_LEVEL: Record<ScheduledRun["state"], number | null> = {
  done: 0.8,
  failed: null,
  missed: null,
  skipped: null,
  running: 0.36,
};
