import { cx, ENTER, FOCUS_INSIDE } from "./styles";
import type { Segment, SegmentKind } from "./timeline";

const COLUMNS =
  "grid grid-cols-[minmax(0,1fr)_5.5rem_3.75rem] @md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)_4.5rem]";

export const timelineClass = {
  root: "@container min-w-0 text-sm",
  grid: "relative w-full",
  row: cx(
    COLUMNS,
    ENTER,
    FOCUS_INSIDE,
    "group/row cursor-pointer items-center rounded-md hover:bg-accent/60 active:bg-accent data-selected:bg-accent",
  ),
  head: cx(
    COLUMNS,
    "mb-1 border-b border-border text-xs text-muted-foreground",
  ),
  columnHeader: "h-7 px-2 leading-7",
  durationHeader: "h-7 pr-2 text-right leading-7",
  axisHeader: "relative h-7 overflow-x-clip",
  // A narrow axis has no room for its times. Each row has its own.
  tick: "absolute top-0 hidden @md:block left-(--waterfall-tick) h-7 border-l border-border pl-1 text-[0.6875rem] leading-7 whitespace-nowrap tabular-nums",
  name: cx(
    FOCUS_INSIDE,
    "flex min-h-8 min-w-0 items-center gap-1.5 rounded-md py-1.5 pr-3 pl-[calc((var(--waterfall-level)-1)*1rem+0.375rem)]",
  ),
  toggle:
    "relative flex size-4 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-transform duration-150 before:absolute before:-inset-2 hover:text-foreground data-expanded:rotate-90 motion-reduce:transition-none [&_svg]:size-3.5",
  toggleSpace: "size-4 shrink-0",
  label: "min-w-0 truncate leading-5",
  /** The selected row says its whole title, for a mouse, a thumb or a key. */
  wholeLabel:
    "group-data-selected/row:whitespace-normal group-data-selected/row:[overflow-wrap:anywhere]",
  bar: cx(FOCUS_INSIDE, "relative h-8 min-w-0 rounded-md"),
  duration: cx(
    FOCUS_INSIDE,
    "rounded-md pr-2 text-right text-xs text-muted-foreground tabular-nums",
  ),
  legend:
    "flex min-h-8 flex-wrap items-end gap-x-4 gap-y-1 px-2 pt-3 text-xs text-muted-foreground",
  legendItem: "inline-flex items-center gap-1.5",
  swatch: "inline-block w-4 rounded-[2px]",
  more: "flex justify-center pt-2",
};

const STRIPES =
  "border border-brick-waiting bg-[repeating-linear-gradient(135deg,var(--brick-waiting)_0_1.5px,transparent_1.5px_5px)]";
const FILL: Record<SegmentKind | "failed", string> = {
  span: "h-px bg-border",
  writing: "h-1 bg-muted-foreground/60",
  approval: cx("h-2.5", STRIPES),
  running: "h-2.5 bg-foreground/80",
  failed: "h-2.5 bg-destructive",
  backoff: "h-0 border-t border-dashed border-muted-foreground",
};
const LIVE_EDGE =
  "after:absolute after:-inset-y-[3px] after:right-0 after:w-0.5 after:rounded-full after:bg-foreground";

/** The look of one kind of bar, also for the legend. */
export const fillClass = (kind: SegmentKind | "failed") => FILL[kind];

export const segmentClass = {
  /** Clips sideways only, so the live edge can stand out above and below. */
  track:
    "pointer-events-none absolute top-1/2 min-w-0.5 -translate-y-1/2 overflow-x-clip rounded-[2px]",
  fill: (segment: Segment) =>
    cx(
      "relative block w-full rounded-[2px]",
      FILL[segment.failed ? "failed" : segment.kind],
      // The clock moves twice a second. This draws the time in between.
      segment.live &&
        "transition-transform duration-500 ease-linear motion-reduce:transition-none",
      segment.live && segment.kind !== "span" && LIVE_EDGE,
    ),
};

export const LEGEND: ReadonlyArray<
  readonly [kind: SegmentKind | "failed", label: string]
> = [
  ["running", "Running"],
  ["failed", "Failed attempt"],
  ["approval", "Waiting for approval"],
  ["backoff", "Waiting to retry"],
  ["writing", "Model writing"],
];
