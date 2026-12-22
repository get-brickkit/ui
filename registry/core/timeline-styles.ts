import { cx } from "./styles";
import type { Segment, SegmentKind } from "./timeline";

export const timelineClass = {
  scroller: "min-w-0 overflow-x-auto",
  root: "relative w-full min-w-104 text-sm",
  row: cx(
    "group/row grid cursor-pointer grid-cols-[minmax(10rem,1fr)_minmax(8rem,1fr)_4rem] items-center border-b border-border/60 last:border-b-0 hover:bg-accent/60 data-selected:bg-accent",
    "outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
  ),
  head: "grid grid-cols-[minmax(10rem,1fr)_minmax(8rem,1fr)_4rem] border-b border-border text-xs text-muted-foreground",
  columnHeader: "h-7 px-2 leading-7",
  durationHeader: "h-7 pr-2 text-right leading-7",
  axisHeader: "relative h-7",
  tick: "absolute top-0 left-(--waterfall-tick) h-7 border-l border-border pl-1 text-[0.6875rem] leading-7 tabular-nums",
  name: "flex h-8 min-w-0 items-center gap-1.5 pr-2 pl-[calc((var(--waterfall-level)-1)*1rem+0.5rem)] outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
  toggle:
    "flex size-4 shrink-0 items-center justify-center rounded-sm text-muted-foreground transition-transform data-expanded:rotate-90 motion-reduce:transition-none [&_svg]:size-3.5",
  toggleSpace: "size-4 shrink-0",
  label: "min-w-0 truncate",
  bar: "relative h-8 min-w-0 outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
  duration:
    "pr-2 text-right text-xs text-muted-foreground tabular-nums outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
  legend:
    "flex flex-wrap gap-x-4 gap-y-1 px-2 pt-2 text-xs text-muted-foreground",
  legendItem: "inline-flex items-center gap-1.5",
  swatch: "inline-block w-4 rounded-[2px]",
};

const STRIPES =
  "border border-brick-waiting bg-[repeating-linear-gradient(135deg,var(--brick-waiting)_0_1.5px,transparent_1.5px_5px)]";
const SEGMENT: Record<SegmentKind | "failed", string> = {
  span: "h-px bg-border",
  writing: "h-1 bg-muted-foreground/50",
  approval: cx("h-2.5", STRIPES),
  running: "h-2.5 bg-foreground/80",
  failed: "h-2.5 bg-destructive",
  backoff: "h-0 border-t border-dashed border-muted-foreground",
};
const LIVE_EDGE =
  "after:absolute after:inset-y-[-3px] after:right-0 after:w-0.5 after:animate-pulse after:rounded-full after:bg-ring motion-reduce:after:animate-none";
/** The look of a bar's part. Pass its kind alone for the legend. */
export function segmentClass(
  segment: Pick<Segment, "kind" | "live" | "failed"> | SegmentKind | "failed",
): string {
  if (typeof segment === "string") return SEGMENT[segment];
  return cx(
    "absolute top-1/2 min-w-0.5 -translate-y-1/2 rounded-[2px]",
    SEGMENT[segment.failed ? "failed" : segment.kind],
    segment.live && segment.kind !== "span" && LIVE_EDGE,
  );
}
export const LEGEND: ReadonlyArray<
  readonly [kind: SegmentKind | "failed", label: string]
> = [
  ["running", "Running"],
  ["failed", "Failed attempt"],
  ["approval", "Waiting for approval"],
  ["backoff", "Waiting to retry"],
  ["writing", "Model writing"],
];
