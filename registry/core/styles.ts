import type { Tone } from "./tone";

/** Joins class names and leaves out the empty ones. */
export function cx(...names: ReadonlyArray<string | false | null | undefined>) {
  return names.filter(Boolean).join(" ");
}

export const FOCUS =
  "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

/** For things that touch their neighbours, where an outer line would be cut. */
export const FOCUS_INSIDE =
  "outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring";

/** A texture, or one flat colour inside an element with `data-dither="off"`. Bars and areas over time have a gradient there. */
export const SOLID = "in-data-[dither=off]:mask-none!";
/** The same for time spent waiting, which stays fainter than work. */
export const SOLID_FAINT = `${SOLID} in-data-[dither=off]:opacity-35`;

/** Something new arrives. It works without script and can be interrupted. */
export const ENTER =
  "transition-[opacity,translate] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)] starting:translate-y-1 starting:opacity-0 motion-reduce:transition-none";

// Buttons

const BUTTON =
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-md border text-sm font-medium whitespace-nowrap select-none transition-[background-color,border-color,color,scale] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.97] motion-reduce:transition-none motion-reduce:active:scale-100 data-pending:opacity-70 disabled:cursor-default disabled:opacity-50 aria-disabled:cursor-default aria-disabled:opacity-50 aria-disabled:active:scale-100 [&_svg]:size-4 [&_svg]:shrink-0";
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
  icon: "relative size-7 before:absolute pointer-coarse:before:-inset-2 [&_svg]:size-3.5",
  /** Sits in a line of text without making it taller. */
  text: "h-5 rounded-sm px-1 text-xs underline underline-offset-4",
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

/** The level of a log line, which is always there as a word too. */
export const LEVEL_TEXT = {
  debug: "text-muted-foreground",
  info: "text-muted-foreground",
  warn: TONE_TEXT.waiting,
  error: TONE_TEXT.bad,
} as const;

// Fields

const FIELD =
  "w-full min-w-0 rounded-md border border-input bg-background text-sm text-foreground transition-colors placeholder:text-muted-foreground disabled:opacity-50 aria-invalid:border-destructive motion-reduce:transition-none";
export const inputClass = cx(FIELD, FOCUS, "h-9 px-2.5");
export const textareaClass = cx(FIELD, FOCUS, "min-h-20 px-2.5 py-2");
export const labelClass =
  "min-w-0 text-xs font-medium text-foreground [overflow-wrap:anywhere]";
export const hintClass =
  "min-w-0 text-xs text-muted-foreground [overflow-wrap:anywhere]";
export const errorClass =
  "min-w-0 text-xs text-destructive [overflow-wrap:anywhere]";

export const checkboxClass = cx(
  FOCUS,
  "inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-sm border border-input bg-background text-primary-foreground data-checked:border-primary data-checked:bg-primary data-disabled:opacity-50 [&_svg]:size-3",
);

export const selectClass = {
  trigger: cx(
    FIELD,
    FOCUS,
    "inline-flex cursor-pointer items-center justify-between gap-2 px-2.5 text-left [&_svg]:size-3.5 [&_svg]:shrink-0",
  ),
  narrow:
    "relative h-7 max-w-44 text-xs before:absolute pointer-coarse:before:-inset-y-2.5 pointer-coarse:before:inset-x-0",
  wide: "h-9",
  /** Without a frame, for a line of text. */
  quiet: cx(
    FOCUS,
    "relative inline-flex h-5 cursor-pointer items-center gap-1 rounded-sm px-1 text-xs whitespace-nowrap text-muted-foreground transition-colors before:absolute hover:text-foreground pointer-coarse:before:-inset-y-2.5 pointer-coarse:before:inset-x-0 motion-reduce:transition-none [&_svg]:size-3 [&_svg]:shrink-0",
  ),
  value: "min-w-0 truncate",
  content:
    "z-50 max-h-(--available-height) min-w-(--anchor-width) max-w-[calc(100vw-2rem)] rounded-md border border-border bg-popover text-popover-foreground shadow-md",
  list: "min-h-0 overflow-y-auto p-1",
  /** A list with a search above it, where only the list scrolls. */
  searched: "flex w-44 flex-col",
  search:
    "h-8.5 w-full shrink-0 border-b border-border bg-transparent px-3 text-xs outline-none placeholder:text-muted-foreground pointer-coarse:text-base",
  none: "px-3 py-2.5 text-xs text-muted-foreground empty:p-0",
  item: "flex min-w-0 cursor-pointer items-center justify-between gap-3 [overflow-wrap:anywhere] rounded-sm px-2 py-1.5 text-xs outline-none data-highlighted:bg-accent data-highlighted:text-accent-foreground [&_svg]:size-3.5",
};

export const segmentedClass = {
  root: "inline-flex shrink-0 gap-0.5",
  item: cx(
    FOCUS,
    "relative cursor-pointer rounded-sm px-2.25 py-1 text-xs leading-4 whitespace-nowrap text-muted-foreground transition-colors before:absolute hover:text-foreground data-checked:bg-muted data-checked:text-foreground pointer-coarse:before:-inset-y-2.5 pointer-coarse:before:inset-x-0 motion-reduce:transition-none",
  ),
};

// Surfaces

/** The first line of a panel: its name, and what belongs to the whole of it. */
export const panelHead = {
  root: "flex min-h-7 flex-wrap items-center gap-x-3.5 gap-y-1",
  title:
    "mr-auto min-w-0 text-[0.8125rem] leading-5 font-medium [overflow-wrap:anywhere]",
  note: "font-normal text-muted-foreground tabular-nums",
};

export const panelClass =
  "min-w-0 rounded-lg border border-border bg-card text-sm text-card-foreground";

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
    "max-h-72 overflow-auto rounded-md bg-muted/60 px-3 py-2 font-mono text-xs leading-relaxed whitespace-pre-wrap text-foreground [overflow-wrap:anywhere]",
  ),
  error: "text-destructive",
  empty: "text-xs leading-6 text-muted-foreground",
  list: "flex flex-col gap-1.5",
  row: "grid min-w-0 grid-cols-[minmax(4rem,7rem)_minmax(0,1fr)] gap-x-3",
  /** A long name or value gets the whole width, one above the other. */
  wideRow: "flex min-w-0 flex-col gap-1",
  key: "font-mono text-xs leading-5 text-muted-foreground [overflow-wrap:anywhere]",
  value:
    "min-w-0 font-mono text-xs leading-5 text-foreground [overflow-wrap:anywhere]",
  more: "flex flex-wrap items-center gap-2 pt-2 text-xs text-muted-foreground",
  caret:
    "ml-px inline-block h-[1em] w-[0.5ch] translate-y-[0.15em] bg-muted-foreground",
};
