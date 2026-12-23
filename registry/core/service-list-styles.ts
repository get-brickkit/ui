import {
  cx,
  FOCUS,
  FOCUS_INSIDE,
  panelClass,
  skeletonClass,
  TONE_TEXT,
} from "./styles";
import type { KnownState } from "./uptime";

/** From this many days on, there is no room between them. */
export const DENSE_DAYS = 120;

export const serviceClass = {
  root: cx(panelClass, "@container overflow-clip outline-none"),
  head: "flex min-h-15 items-baseline justify-between gap-4 px-4 pt-6 pb-3 @3xl:px-8",
  title: "text-[0.8125rem] leading-5 font-medium",
  /** What the days are, or the one that somebody reads. */
  reads:
    "min-w-0 text-right text-xs leading-5 text-muted-foreground tabular-nums",
  item: "border-t border-border",
  row: "group/row relative grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-3 px-4 py-4.5 hover:bg-muted/50 data-open:bg-muted/50 @3xl:grid-cols-[10.75rem_minmax(0,1fr)_4.625rem_4.625rem] @3xl:gap-x-6.5 @3xl:px-8",
  /** One edge along the row and what it opened. */
  opened:
    "relative before:pointer-events-none before:absolute before:inset-y-0 before:left-0 before:z-1 before:w-0.5 before:bg-primary",
  names: "min-w-0",
  name: "text-[1.0625rem] leading-[1.25] font-medium tracking-[-0.02em]",
  /** The whole row can be pressed. The days are above it, and have their own keys. */
  open: cx(
    FOCUS_INSIDE,
    "flex w-full cursor-pointer items-center gap-2.25 text-left after:absolute after:inset-0 [&:focus-visible]:outline-none [&:focus-visible]:after:outline-2 [&:focus-visible]:after:-outline-offset-2 [&:focus-visible]:after:outline-ring",
  ),
  nameText: "min-w-0 truncate",
  square: "size-2 shrink-0",
  address:
    "mt-0.75 block truncate font-mono text-xs leading-4.5 text-muted-foreground",
  /** On a phone the head is far away, so the day is read out here. */
  addressWide: "group-data-reading/row:@max-3xl:hidden",
  dayNarrow: "hidden font-sans group-data-reading/row:@max-3xl:block",
  days: cx(
    FOCUS,
    "relative z-1 flex h-9 cursor-pointer touch-pan-y items-stretch gap-px @max-3xl:order-last @max-3xl:col-span-full data-dense:gap-0 @4xl:not-data-dense:gap-0.5",
  ),
  day: "group/day flex min-w-0 flex-1 flex-col",
  downPart: "shrink-0 bg-destructive",
  upPart:
    "min-h-0 flex-1 bg-foreground/45 group-data-active/day:bg-foreground/85",
  notChecked:
    "flex-1 border border-border group-data-active/day:border-foreground/60",
  numbers: "text-right text-sm leading-5 tabular-nums @3xl:contents",
  uptime: "block @3xl:text-right",
  state: "block text-[0.8125rem] @3xl:text-right @3xl:text-sm",
  detail: "bg-muted/50",
  waiting:
    "flex h-20 items-center gap-6.5 border-t border-border px-4 @3xl:px-8",
  loading: cx(skeletonClass, "h-9 flex-1"),
  loadingName: cx(skeletonClass, "h-5 w-32"),
};

export const STATE_TEXT: Record<KnownState, string> = {
  up: "text-muted-foreground",
  slow: TONE_TEXT.waiting,
  down: TONE_TEXT.bad,
  unknown: "text-muted-foreground",
};
export const STATE_NAME: Record<KnownState, string> = {
  up: "",
  slow: "",
  down: TONE_TEXT.bad,
  unknown: "",
};
/** Nobody knows, so it is an outline. */
export const STATE_SQUARE: Record<KnownState, string> = {
  up: "bg-brick-good",
  slow: "bg-brick-waiting",
  down: "bg-destructive",
  unknown: "border border-muted-foreground",
};
