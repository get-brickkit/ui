import { cx, FOCUS, panelClass, skeletonClass, TONE_TEXT } from "./styles";

/** The names and gaps are smaller at first, so the bars have room. */
const COLUMNS =
  "@3xl:grid-cols-[9.5rem_minmax(0,1fr)_4.5rem_4rem_4.75rem_3rem_4rem] @3xl:gap-x-3 @4xl:grid-cols-[13rem_minmax(0,1fr)_5rem_4.25rem_4.75rem_3.5rem_5rem] @4xl:gap-x-5";

export const queueClass = {
  root: cx(panelClass, "@container overflow-clip"),
  head: cx(
    "hidden min-h-9 items-center px-8 text-xs text-muted-foreground @3xl:grid",
    COLUMNS,
  ),
  right: "@3xl:text-right",
  row: cx(
    "grid grid-cols-4 items-center gap-x-3 gap-y-3 border-t border-border px-4 py-3.5 first:border-t-0 hover:bg-muted/50 data-chosen:bg-muted/50 @3xl:min-h-18.5 @3xl:px-8 @3xl:py-2 @3xl:first:border-t",
    COLUMNS,
  ),
  chosen:
    "relative before:pointer-events-none before:absolute before:inset-y-0 before:left-0 before:w-0.5 before:bg-primary",
  names: "col-span-3 min-w-0 @3xl:col-span-1",
  name: cx(
    FOCUS,
    "min-w-0 rounded-sm text-[1.0625rem] leading-[1.35] font-medium tracking-[-0.02em]",
  ),
  choose: cx(
    FOCUS,
    "block max-w-full cursor-pointer rounded-sm text-left hover:underline hover:underline-offset-4",
  ),
  /** Cut in the middle, so its end can be read. */
  parts: "flex min-w-0",
  start: "min-w-0 truncate",
  end: "shrink-0 whitespace-pre",
  more: "flex justify-center border-t border-border p-5",
  says: "truncate text-xs leading-4.5",
  late: TONE_TEXT.waiting,
  /** The bars are thin, so the dots of their texture are small. */
  history:
    "relative order-1 col-span-full flex h-8.5 [--dither-cell:1px] items-end gap-px data-dense:gap-0! border-b border-border @3xl:order-none @3xl:col-span-1 @5xl:gap-0.5",
  bar: "min-w-0 flex-1",
  /** In a very narrow place there are two beside each other, and not four. */
  number:
    "order-2 @max-[18.5rem]:col-span-2 @3xl:col-span-1 min-w-0 text-[0.8125rem] whitespace-nowrap tabular-nums @3xl:order-none @3xl:text-right",
  /** Over the numbers in a wide place, and under each in a narrow one. */
  label: "block text-xs text-muted-foreground @3xl:sr-only",
  none: "text-muted-foreground",
  failed: "text-destructive",
  action: "justify-self-end @max-3xl:col-start-4 @max-3xl:row-start-1",
  waiting:
    "flex h-18.5 items-center gap-6 border-t border-border px-4 first:border-t-0 @3xl:px-8",
  loading: cx(skeletonClass, "h-8 flex-1"),
  loadingName: cx(skeletonClass, "h-5 w-32"),
};
