import type { TryRow } from "./jobs";
import {
  cx,
  FOCUS,
  panelClass,
  skeletonClass,
  SOLID,
  SOLID_FAINT,
} from "./styles";

export const jobClass = {
  root: cx(panelClass, "@container px-4 pt-4 pb-7 @3xl:px-8"),
  head: "flex flex-wrap items-end gap-x-6 gap-y-3.5",
  words: "min-w-60 flex-1",
  title:
    "text-[1.75rem] leading-[1.1] font-medium tracking-[-0.04em] tabular-nums [overflow-wrap:anywhere] @3xl:text-[2rem]",
  /** Room for two lines, so a longer sentence does not move the tries. */
  text: "mt-2 min-h-10 max-w-[56ch] text-[0.8125rem] leading-5 text-pretty text-muted-foreground tabular-nums [overflow-wrap:anywhere]",
  actions: "flex flex-wrap gap-2.5",
  earlier: "mt-4",
  tries: cx(FOCUS, "mt-4 rounded-sm"),
  row: "grid min-h-12.5 grid-cols-[2.75rem_minmax(0,1fr)_4rem] items-center gap-x-3 gap-y-1.5 border-t border-border py-2 text-[0.8125rem] @2xl:grid-cols-[3.25rem_minmax(0,1.1fr)_minmax(0,1.2fr)_4rem] @2xl:gap-x-4 @2xl:py-1",
  label: "text-muted-foreground tabular-nums",
  note: "block text-xs text-muted-foreground tabular-nums [overflow-wrap:anywhere]",
  line: "relative h-5 border-b border-border @max-2xl:order-last @max-2xl:col-span-full",
  fill: "absolute inset-y-0 min-w-0.5",
  took: "text-right text-muted-foreground tabular-nums",
  facts: "mt-4 border-t border-border",
  fact: "grid grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 border-b border-border py-1.75 font-mono text-xs leading-4.5",
  factName: "text-muted-foreground [overflow-wrap:anywhere]",
  factValue: "min-w-0 [overflow-wrap:anywhere]",
  loading: cx(skeletonClass, "h-5"),
};

/** Work is dense, waiting is thin, and what failed is solid. */
export const TRY_FILL: Record<TryRow["kind"], string> = {
  work: cx(SOLID, "bg-foreground/85"),
  waiting: cx(SOLID_FAINT, "bg-brick-waiting"),
  failed: "bg-destructive",
};
export const TRY_LEVEL: Record<TryRow["kind"], number | null> = {
  work: 0.8,
  waiting: 0.36,
  failed: null,
};
