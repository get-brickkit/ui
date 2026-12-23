import { cx, FOCUS_INSIDE, panelClass, skeletonClass } from "./styles";

/** The height of a row in pixels. The list counts on it, so change it here only. */
export const ROW_HEIGHT = 34;
export const SIZES = { row: ROW_HEIGHT };

export const logClass = {
  root: cx(panelClass, "@container flex h-154 flex-col overflow-hidden"),
  head: "border-b border-border px-4 pt-5 pb-3 sm:px-6",
  failed: "font-normal text-destructive",
  clear: "@max-lg:hidden",
  list: cx(
    FOCUS_INSIDE,
    "min-h-0 flex-1 overflow-y-auto overscroll-y-auto [scrollbar-width:thin]",
  ),
  row: "group/row grid cursor-pointer grid-cols-[3rem_2.5rem_minmax(0,1fr)_6.25rem] items-center gap-3 border-b border-border px-4 font-mono text-xs hover:bg-muted/50 aria-selected:bg-muted aria-selected:shadow-[inset_2px_0_var(--primary)] sm:px-6 @2xl:grid-cols-[var(--time,4.5rem)_3.25rem_2.5rem_minmax(0,1.5fr)_minmax(0,1.2fr)_7.25rem]",
  time: "truncate text-muted-foreground tabular-nums @max-2xl:hidden",
  method: "truncate text-muted-foreground",
  status: "tabular-nums [&_svg]:size-3.5",
  route: "truncate text-foreground",
  note: "truncate font-sans text-[0.8125rem] @max-2xl:hidden",
  took: "flex items-center justify-end gap-2 tabular-nums",
  /** A fixed place, so the bars of all rows end on one line. */
  duration: "min-w-[5ch] text-right",
  bar: "h-1 max-w-11 shrink-0 bg-foreground/60 data-slow:bg-destructive",
  loading: cx(skeletonClass, "h-3"),
};
