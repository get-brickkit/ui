import { cx, panelClass, skeletonClass } from "./styles";

export const incidentClass = {
  root: cx(panelClass, "@container"),
  head: "flex min-h-15 items-baseline px-4 pt-6 pb-3 @sm:px-8",
  heading: "text-[0.8125rem] leading-5 font-medium",
  list: "px-4 pb-8 @sm:px-8",
  incident:
    "not-first:mt-8 not-first:border-t not-first:border-border not-first:pt-7",
  title:
    "text-2xl leading-[1.12] font-medium tracking-[-0.035em] text-balance [overflow-wrap:anywhere]",
  when: "mt-1.75 min-h-5 text-[0.8125rem] leading-5 text-muted-foreground tabular-nums",
  steps: "mt-5",
  /** The line goes from one square to the next. */
  step: "relative grid grid-cols-[3.25rem_0.6875rem_minmax(0,1fr)] gap-3 pb-4.5 text-[0.8125rem] leading-5 last:pb-0 not-last:after:absolute not-last:after:top-3.5 not-last:after:-bottom-1.25 not-last:after:left-17 not-last:after:w-px not-last:after:bg-border",
  time: "text-muted-foreground tabular-nums",
  square: "relative z-1 mt-1.25 size-2.25",
  text: "min-w-0 text-pretty [overflow-wrap:anywhere]",
  note: "block text-xs leading-4.5 text-muted-foreground",
  calm: "text-[0.8125rem] leading-5 text-muted-foreground",
  loadingTitle: cx(skeletonClass, "h-6 w-3/4"),
  loadingStep: cx(skeletonClass, "mt-4 h-4 w-1/2"),
};
export const STEP_SQUARE = {
  bad: "bg-destructive",
  good: "bg-brick-good",
  plain: "bg-muted-foreground",
} as const;
