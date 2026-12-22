import { cx, FOCUS, panelClass } from "./styles";

export const evalClass = {
  root: cx(panelClass, "@container"),
  toolbar:
    "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border px-3 py-2.5",
  baseline:
    "flex items-center gap-2 text-xs whitespace-nowrap text-muted-foreground",
  count: "text-xs text-muted-foreground tabular-nums",
  scroller: cx(FOCUS, "overflow-x-auto"),
  table: "w-full border-collapse text-sm",
  headCell:
    "min-w-36 border-b border-l border-border p-0 text-left align-top font-normal",
  // The case names stay in view while the columns scroll under them.
  caseHead:
    "sticky left-0 z-10 w-1/3 min-w-40 border-b border-border bg-card p-0 text-left align-top font-normal @max-md:min-w-32",
  sort: cx(
    FOCUS,
    "flex w-full max-w-72 cursor-pointer items-start gap-1 px-3 pt-2.5 pb-1 text-left leading-5 font-medium hover:text-foreground [overflow-wrap:anywhere] [&_svg]:mt-0.75 [&_svg]:size-3.5 [&_svg]:shrink-0 [&_svg]:text-muted-foreground",
  ),
  summary: "flex flex-col gap-0.5 px-3 pb-2.5 text-xs text-muted-foreground",
  rate: "text-base font-medium text-foreground tabular-nums",
  missing: "font-medium text-brick-waiting",
  regressed: "font-medium text-destructive",
  row: "group/row border-b border-border last:border-b-0",
  caseCell:
    "sticky left-0 z-10 bg-card p-0 text-left align-top font-normal group-hover/row:bg-accent group-data-open/row:bg-accent",
  caseButton: cx(
    FOCUS,
    "flex w-full min-w-40 cursor-pointer @3xl:min-w-64 items-start gap-1.5 px-2 py-2 text-left leading-5 [overflow-wrap:anywhere] focus-visible:-outline-offset-2",
  ),
  /** Three lines are enough to know a case by. Open, it has all of them. */
  caseName: "line-clamp-3 min-w-0 group-data-open/row:line-clamp-none",
  chevron:
    "mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-data-open/row:rotate-90 motion-reduce:transition-none",
  cell: "border-l border-border px-3 py-2 align-top group-hover/row:bg-accent/60",
  cellLine: "flex items-center justify-between gap-2",
  score: "text-xs text-muted-foreground tabular-nums",
  mark: "text-xs leading-5 font-medium",
  detailCell: "border-b border-border bg-background p-0",
  // As wide as what is on screen, however wide the table is.
  detail:
    "sticky left-0 flex w-[100cqw] max-w-full flex-col gap-4 p-4 @max-md:p-3",
  compare: "grid gap-4 @2xl:grid-cols-2",
  resultHead: "flex flex-wrap items-center justify-between gap-2",
  more: "flex justify-center border-t border-border p-2",
};
