import { CALM_AREA } from "./chart-styles";
import { cx, panelClass, skeletonClass } from "./styles";

export const responseClass = {
  root: cx(panelClass, "@container px-4 pt-5 pb-6 @3xl:px-8 @3xl:pb-8"),
  head: "flex flex-wrap items-end gap-x-3.5 gap-y-2.5",
  now: "text-[min(4rem,17cqw)] leading-[0.9] font-medium tracking-[-0.05em] tabular-nums",
  bad: "text-destructive",
  muted: "text-muted-foreground",
  note: "pb-0.5 text-[0.8125rem] leading-5 text-muted-foreground @max-lg:w-full",
  facts:
    "flex w-full justify-between gap-x-7.5 gap-y-2 pt-2 @lg:ml-auto @lg:w-auto @lg:pt-0 @lg:text-right",
  fact: "flex flex-col-reverse text-xs leading-5 text-muted-foreground",
  value:
    "text-[1.0625rem] leading-6 font-medium tracking-[-0.02em] text-foreground tabular-nums",
  plot: "relative mt-5.5 h-37.5",
  area: "absolute inset-0",
  shade: cx(CALM_AREA, "size-full"),
  line: "absolute inset-0 size-full overflow-visible fill-none stroke-foreground/85 stroke-[1.5]",
  outage: "absolute inset-y-0 border-x border-destructive bg-destructive/13",
  empty:
    "absolute inset-0 grid place-items-center text-sm text-muted-foreground",
  axis: "mt-2.5 flex min-h-5 justify-between gap-3 text-xs leading-5 text-muted-foreground",
  loadingNow: cx(skeletonClass, "h-[0.9em] w-[3em]"),
  loadingPlot: cx(skeletonClass, "mt-5.5 h-37.5"),
};
