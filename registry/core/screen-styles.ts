import { cx, ENTER, panelClass } from "./styles";

export const screenClass = {
  root: cx(
    panelClass,
    "@container relative flex flex-col overflow-clip",
    // While the connection is down, what spins is only known to have been busy.
    "data-[connection=reconnecting]:[&_svg]:[animation-play-state:paused]",
  ),
  header: "flex flex-col gap-1 border-b border-border px-4 py-3",
  headerRow: "flex min-w-0 flex-wrap items-center gap-x-4 gap-y-1",
  title: "min-w-0 flex-1 basis-56 truncate text-base font-medium",
  facts: "flex flex-wrap items-center gap-x-4 gap-y-1",
  elapsed: "min-w-13 text-xs text-muted-foreground tabular-nums @xl:text-right",
  summaryRow: "flex min-h-5 min-w-0 items-center justify-between gap-3",
  summary: "min-w-0 text-xs tabular-nums [overflow-wrap:anywhere]",
  calm: "text-muted-foreground",
  failure: "text-destructive",
  reconnect: "shrink-0",
  // Side by side the body keeps one height and each side scrolls by itself, so
  // nothing that happens in the run can move the page. Set --brick-run-height
  // to change it.
  body: "grid min-w-0 grid-cols-1 @3xl:h-(--brick-run-height,30rem) @3xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]",
  timeline:
    "min-w-0 p-2 pb-3 @3xl:overflow-y-auto @3xl:border-r @3xl:border-border",
  // On a phone the parts of the side join the grid, so the approvals can stick
  // to the bottom of the window over the timeline.
  side: "contents @3xl:block @3xl:overflow-y-auto",
  records: "order-1 min-w-0 @max-3xl:border-t @max-3xl:border-border",
  approvals: cx(
    "sticky bottom-0 z-10 order-3 flex max-h-[75dvh] min-w-0 flex-col gap-2 overflow-y-auto border-t border-border bg-card p-3 @3xl:static @3xl:max-h-none @3xl:border-t-0",
    ENTER,
  ),
  step: "order-2 min-w-0 p-4 outline-none @max-3xl:border-t @max-3xl:border-border",
  stepHead: "mb-2 flex h-5 items-center justify-between gap-2",
  text: "max-w-prose text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]",
};
