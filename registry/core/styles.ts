import type { Segment, SegmentKind } from "./timeline";
import type { Tone } from "./tone";

/** Joins class names and leaves out the empty ones. */
export function cx(...names: ReadonlyArray<string | false | null | undefined>) {
  return names.filter(Boolean).join(" ");
}

const FOCUS =
  "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

// Buttons

const BUTTON =
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-md border text-sm font-medium whitespace-nowrap select-none transition-colors motion-reduce:transition-none disabled:cursor-default disabled:opacity-50 aria-disabled:cursor-default aria-disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0";
const BUTTON_VARIANT = {
  primary:
    "border-transparent bg-primary text-primary-foreground hover:bg-primary/85",
  outline:
    "border-input bg-background text-foreground hover:bg-accent hover:text-accent-foreground",
  ghost:
    "border-transparent text-muted-foreground hover:bg-accent hover:text-accent-foreground",
} as const;
const BUTTON_SIZE = {
  md: "h-9 px-3.5",
  sm: "h-7 px-2.5 text-xs [&_svg]:size-3.5",
  icon: "size-7 [&_svg]:size-3.5",
} as const;
export type ButtonVariant = keyof typeof BUTTON_VARIANT;
export type ButtonSize = keyof typeof BUTTON_SIZE;
export const buttonClass = (
  variant: ButtonVariant = "outline",
  size: ButtonSize = "sm",
) => cx(BUTTON, FOCUS, BUTTON_VARIANT[variant], BUTTON_SIZE[size]);

// Status

export const TONE_TEXT: Record<Tone, string> = {
  waiting: "text-brick-waiting",
  running: "text-foreground",
  good: "text-brick-good",
  bad: "text-destructive",
  muted: "text-muted-foreground",
};
export const statusClass = (tone: Tone) =>
  cx(
    "inline-flex min-w-0 items-center gap-1.5 text-xs font-medium whitespace-nowrap tabular-nums [&_svg]:size-3.5 [&_svg]:shrink-0",
    TONE_TEXT[tone],
  );
export const SPIN = "animate-spin motion-reduce:animate-none";

// Fields

const FIELD =
  "w-full min-w-0 rounded-md border border-input bg-background text-sm text-foreground transition-colors placeholder:text-muted-foreground disabled:opacity-50 aria-invalid:border-destructive motion-reduce:transition-none";
export const inputClass = cx(FIELD, FOCUS, "h-9 px-2.5");
export const textareaClass = cx(FIELD, FOCUS, "min-h-20 px-2.5 py-2");
export const labelClass = "text-xs font-medium text-foreground";
export const hintClass = "text-xs text-muted-foreground";
export const errorClass = "text-xs text-destructive";

// Surfaces

export const panelClass =
  "min-w-0 rounded-lg border border-border bg-card text-sm text-card-foreground";
export const headingClass =
  "min-w-0 text-sm font-medium [overflow-wrap:anywhere]";
export const wrapClass = "[overflow-wrap:anywhere]";

export const noticeClass = {
  root: "flex min-h-32 flex-col items-center justify-center gap-2 px-4 py-8 text-center text-sm",
  title: "font-medium text-foreground",
  text: "max-w-prose text-muted-foreground [overflow-wrap:anywhere]",
};

export const skeletonClass =
  "animate-pulse rounded-md bg-muted motion-reduce:animate-none";

// Text block

export const textBlockClass = {
  root: "min-w-0",
  header: "flex h-7 items-center justify-between gap-2",
  title: "text-xs font-medium text-muted-foreground",
  body: cx(
    FOCUS,
    "max-h-72 overflow-auto rounded-md border border-border bg-muted/50 px-3 py-2 font-mono text-xs leading-relaxed whitespace-pre-wrap text-foreground [overflow-wrap:anywhere]",
  ),
  error: "border-destructive/40 text-destructive",
  empty: "text-xs leading-6 text-muted-foreground",
  list: "flex flex-col divide-y divide-border rounded-md border border-border",
  row: "grid grid-cols-1 gap-x-3 px-3 py-1.5 @sm:grid-cols-[minmax(5rem,9rem)_minmax(0,1fr)]",
  key: "font-mono text-xs leading-5 text-muted-foreground [overflow-wrap:anywhere]",
  value:
    "min-w-0 font-mono text-xs leading-5 text-foreground [overflow-wrap:anywhere]",
  more: "flex flex-wrap items-center gap-2 pt-2 text-xs text-muted-foreground",
  caret:
    "ml-px inline-block h-[1em] w-[0.5ch] translate-y-[0.15em] animate-pulse bg-muted-foreground motion-reduce:animate-none",
};

// Approval card

export const approvalClass = {
  root: cx(panelClass, "flex flex-col gap-3 p-4"),
  open: "border-brick-waiting/60",
  header: "flex flex-wrap items-start justify-between gap-x-4 gap-y-1",
  name: "font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]",
  summary: "text-sm text-foreground [overflow-wrap:anywhere]",
  meta: "flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground",
  risk: "inline-flex items-center gap-1 [&_svg]:size-3.5",
  highRisk: "font-medium text-destructive",
  countdown:
    "inline-flex min-w-28 items-center gap-1 tabular-nums [&_svg]:size-3.5",
  actions: "flex flex-wrap items-center gap-2",
  reason: "flex-1 basis-48",
  footer: "flex items-start justify-between gap-3",
  error: "text-destructive",
  // Room for one line, so the buttons do not move when a message appears.
  message: "min-h-4 text-xs text-muted-foreground [overflow-wrap:anywhere]",
};

// Tool call

export const toolCallClass = {
  root: panelClass,
  trigger: cx(
    FOCUS,
    "group flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-lg px-3 py-2.5 text-left",
  ),
  chevron:
    "size-4 shrink-0 text-muted-foreground transition-transform group-data-open:rotate-90 motion-reduce:transition-none",
  title: "min-w-0 flex-1 truncate font-medium",
  name: "font-mono text-xs font-normal text-muted-foreground",
  duration:
    "min-w-14 shrink-0 text-right text-xs text-muted-foreground tabular-nums",
  body: "flex flex-col gap-4 border-t border-border px-3 pt-3 pb-4",
  sectionTitle: "text-xs leading-7 font-medium text-muted-foreground",
  approval: "text-sm text-foreground [overflow-wrap:anywhere]",
  attempts:
    "flex flex-col divide-y divide-border rounded-md border border-border",
  attempt: "flex flex-col gap-1 px-3 py-2",
  attemptHead: "flex items-center justify-between gap-3 text-xs",
  attemptError: "font-mono text-xs text-destructive [overflow-wrap:anywhere]",
};

// Timeline

export const timelineClass = {
  scroller: "min-w-0 overflow-x-auto",
  root: "relative w-full min-w-104 text-sm",
  row: cx(
    "group/row grid cursor-pointer grid-cols-[minmax(9rem,2fr)_minmax(8rem,3fr)_4rem] items-center border-b border-border/60 last:border-b-0 hover:bg-accent/60 data-selected:bg-accent",
    "outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
  ),
  head: "grid grid-cols-[minmax(9rem,2fr)_minmax(8rem,3fr)_4rem] border-b border-border text-xs text-muted-foreground",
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

// Agent run screen

export const screenClass = {
  root: cx(panelClass, "@container flex flex-col overflow-clip bg-background"),
  header: "flex flex-col gap-1 border-b border-border px-4 py-3",
  headerRow: "flex flex-wrap items-center gap-x-4 gap-y-1",
  title: "min-w-0 flex-1 basis-48 truncate text-base font-medium",
  facts: "flex flex-wrap items-center gap-x-4 gap-y-1",
  elapsed: "min-w-12 text-xs text-muted-foreground tabular-nums",
  // Always there, so a dropped connection does not push the page down.
  messageRow: "flex min-h-7 items-center justify-between gap-3",
  message: "min-w-0 text-xs text-muted-foreground [overflow-wrap:anywhere]",
  reconnect: "shrink-0",
  pinned:
    "sticky top-0 z-10 flex flex-col gap-2 border-b border-border bg-background px-4 py-3",
  body: "grid min-w-0 grid-cols-1 @3xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]",
  timeline: "min-w-0 border-b border-border p-2 @3xl:border-r @3xl:border-b-0",
  detail: "min-w-0 p-4 outline-none",
  detailHead: "mb-2 flex h-7 items-center justify-between gap-2",
  text: "max-w-prose text-sm leading-relaxed whitespace-pre-wrap text-foreground [overflow-wrap:anywhere]",
};
