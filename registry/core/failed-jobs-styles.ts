import { cx, panelClass, skeletonClass } from "./styles";

export const failedClass = {
  root: cx(panelClass, "@container overflow-clip"),
  head: "flex items-baseline justify-between gap-4 px-4 pt-6 pb-3 @sm:px-8",
  title: "text-[0.9375rem] leading-5 font-medium",
  total: "text-xs text-muted-foreground tabular-nums",
  group: "border-t border-border px-4 py-4 @sm:px-8",
  line: "flex items-baseline justify-between gap-3",
  reason:
    "min-w-0 rounded-sm outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring text-[1.0625rem] leading-[1.35] font-medium tracking-[-0.02em] [overflow-wrap:anywhere]",
  short: "line-clamp-3",
  whole: "mt-1",
  count:
    "text-[1.0625rem] font-medium tracking-[-0.02em] text-muted-foreground tabular-nums data-some:text-destructive",
  /** Room for two lines, so the buttons do not move when it says more. */
  text: "mt-0.5 min-h-9 text-xs leading-4.5 text-pretty text-muted-foreground tabular-nums",
  actions: "mt-2.5 flex min-h-7 flex-wrap gap-2.5",
  more: "border-t border-border px-4 py-4 @sm:px-8",
  waiting: "border-t border-border px-4 py-5 @sm:px-8",
  loading: cx(skeletonClass, "h-5 w-3/4"),
};
