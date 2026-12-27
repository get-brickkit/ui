import { cx, FOCUS, FOCUS_INSIDE, panelClass, skeletonClass } from "./styles";

export const jobListClass = {
  root: cx(
    panelClass,
    // The browser would hold on to a row below what is open, and move the rest.
    "@container scroll-mt-(--brick-top,0px) overflow-clip outline-none [overflow-anchor:none]",
  ),
  find: "relative flex items-center gap-4 border-b border-border pr-4 focus-within:shadow-[inset_0_-1px_var(--primary)] @3xl:pr-8",
  search:
    "peer h-16 min-w-0 flex-1 bg-transparent pl-4 text-2xl font-medium tracking-[-0.035em] text-foreground outline-none placeholder:text-muted-foreground @3xl:h-19.5 @3xl:pl-8 @3xl:text-[1.75rem] [&::-webkit-search-cancel-button]:appearance-none",
  /** It says how to get here, so it goes once somebody is. */
  key: "order-last @max-3xl:hidden peer-focus:invisible peer-[:not(:placeholder-shown)]:invisible",
  states: "flex flex-wrap gap-x-6 gap-y-2 px-4 py-4 @3xl:px-8",
  state: cx(
    FOCUS,
    "relative cursor-pointer rounded-sm pb-0.5 text-[0.8125rem] text-muted-foreground before:absolute before:-inset-x-2 before:-inset-y-1 hover:text-foreground data-chosen:text-foreground data-chosen:shadow-[0_2px_var(--primary)] pointer-coarse:before:-inset-y-2",
  ),
  count:
    "mr-0.5 text-[1.0625rem] font-medium tracking-[-0.02em] text-foreground tabular-nums",
  note: "flex h-8.5 items-center gap-3 border-y border-border px-4 text-xs text-muted-foreground @3xl:px-8",
  queue: "ml-auto flex min-w-0 items-center gap-2",
  queueName: "min-w-0 truncate text-foreground",
  stale:
    "border-b border-border px-4 py-2 text-xs [overflow-wrap:anywhere] @3xl:px-8",
  item: "border-b border-border last:border-b-0",
  opened:
    "relative bg-muted/50 before:pointer-events-none before:absolute before:inset-y-0 before:left-0 before:z-1 before:w-0.5 before:bg-primary",
  row: "grid h-14.5 w-full grid-cols-[minmax(0,1fr)_5.75rem] items-center gap-4 px-4 text-left text-[0.8125rem] @xl:grid-cols-[minmax(0,1fr)_4.5rem_6rem] @3xl:px-8",
  press: cx(FOCUS_INSIDE, "cursor-pointer hover:bg-muted/50"),
  words: "min-w-0",
  title: "flex min-w-0 items-baseline gap-2",
  name: "min-w-0 truncate font-medium text-foreground",
  id: "min-w-0 shrink-2 truncate font-mono text-xs text-muted-foreground",
  text: "block truncate text-xs leading-5 text-muted-foreground tabular-nums",
  took: "text-right text-muted-foreground tabular-nums @max-xl:hidden",
  now: "text-right",
  more: "flex justify-center border-t border-border p-5",
  waiting:
    "flex h-14.5 items-center border-t border-border px-4 first:border-t-0 @3xl:px-8",
  loading: cx(skeletonClass, "h-5 w-2/3"),
};
