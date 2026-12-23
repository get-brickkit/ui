import { cx, FOCUS, FOCUS_INSIDE, panelClass, skeletonClass } from "./styles";

/** The height of a row in pixels, on a wide list. */
export const ROW = 36;
/** Rows before "Show more". Each press shows twice as many. */
export const ROWS_AT_ONCE = 40;

export const streamClass = {
  root: cx(panelClass, "@container relative overflow-clip outline-none"),
  /**
   * The list counts on `--row`, so all rows have one height. On a phone the
   * message is on a line of its own. `--brick-top` is the height of what stays
   * at the top of your page, such as a header.
   */
  list: "scroll-mt-(--brick-top,0px) [--row:62px] [overflow-anchor:none] @3xl:[--row:36px]",
  all: "relative",
  item: "relative",
  apart: "absolute inset-x-0",
  /** One edge along the row and what it opened. */
  opened:
    "before:pointer-events-none before:absolute before:inset-y-0 before:left-0 before:z-1 before:w-0.5 before:bg-primary",
  row: cx(
    FOCUS_INSIDE,
    "grid h-(--row) w-full scroll-mt-(--brick-top,0px) scroll-mb-4 cursor-pointer grid-cols-[3.875rem_3.125rem_minmax(0,1fr)_auto] content-center items-center gap-x-2.5 gap-y-1 border-b border-border/60 px-4 text-left font-mono text-xs leading-4.5 transition-colors duration-300 hover:bg-muted/50 aria-expanded:border-transparent aria-expanded:bg-muted/50 motion-reduce:transition-none @3xl:grid-cols-[6.5rem_3.875rem_6rem_minmax(0,1fr)_auto] @3xl:gap-x-3.5 @3xl:px-8",
  ),
  /** A line that has just come. */
  fresh: "starting:bg-primary/12",
  time: "text-muted-foreground tabular-nums",
  part: "@max-3xl:hidden",
  service: "truncate text-muted-foreground",
  message:
    "truncate text-foreground @max-3xl:col-span-full @max-3xl:row-start-2",
  calm: "text-muted-foreground",
  summary: "ml-1.75 text-muted-foreground @max-3xl:hidden",
  times:
    "col-start-4 row-start-1 bg-muted px-2 text-foreground tabular-nums @3xl:col-start-5",
  mark: "bg-primary/25 text-foreground",

  open: "grid gap-x-14 gap-y-4 border-b border-border bg-muted/50 px-4 pt-1.5 pb-6 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] @3xl:pt-4.5 @3xl:pr-8 @3xl:pb-7.5 @3xl:pl-56.5",
  heading:
    "max-w-[40ch] text-[1.375rem] leading-[1.3] font-medium tracking-[-0.03em] text-balance [overflow-wrap:anywhere]",
  wide: "min-w-0 @3xl:col-span-2",
  facts: "min-w-0",
  fact: "grid grid-cols-[6.5rem_minmax(0,1fr)] border-b border-border py-1.75 font-mono text-xs leading-4.5",
  name: "pr-3 text-muted-foreground [overflow-wrap:anywhere]",
  value: "min-w-0 whitespace-pre-wrap [overflow-wrap:anywhere]",
  /** Pressing a value looks for it. */
  pick: cx(
    FOCUS,
    "cursor-pointer text-left whitespace-pre-wrap decoration-muted-foreground underline-offset-4 [overflow-wrap:anywhere] hover:underline",
  ),
  near: "min-w-0",
  nearTitle: "pt-1.5 pb-1 text-xs leading-4.5 text-muted-foreground",
  nearLine:
    "grid grid-cols-[3.875rem_minmax(0,1fr)] gap-3 border-b border-border py-1.75 font-mono text-xs leading-4.5 text-muted-foreground tabular-nums aria-[current]:text-foreground",
  actions: "-ml-1 mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-2",

  more: "flex min-h-24 items-center justify-center",
  none: "grid min-h-96 place-items-center",
  /** It stays in view over the rows, and pushes nothing down. */
  over: "pointer-events-none sticky top-[calc(var(--brick-top,0px)+0.75rem)] z-10 flex h-0 flex-col items-center gap-2 px-4 *:pointer-events-auto *:shrink-0",
  fresher: cx(
    FOCUS,
    "mt-3 cursor-pointer rounded-md bg-foreground px-3.5 py-1.5 text-xs font-medium text-background tabular-nums hover:bg-foreground/85 pointer-coarse:py-2.5",
  ),
  stale:
    "mt-3 max-w-full rounded-md border border-border bg-popover px-3.5 py-1.5 text-xs text-destructive [overflow-wrap:anywhere]",
  waiting:
    "flex h-(--row) items-center border-b border-border/60 px-4 @3xl:px-8",
  loading: cx(skeletonClass, "h-3"),
};
