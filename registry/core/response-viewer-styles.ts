import { CODE_COLOURS, LINK, SCROLLS } from "./api-styles";
import { cx, FOCUS_INSIDE, panelClass, SOLID_FAINT } from "./styles";

/** How far each level of a body goes to the right. */
const STEP = 1.5;

export const responseClass = {
  root: cx(
    panelClass,
    CODE_COLOURS,
    "flex min-h-80 flex-col overflow-hidden text-[0.8125rem]",
  ),
  title: "mr-auto font-medium",
  empty:
    "relative grid flex-1 place-items-center overflow-hidden px-4 py-10 text-center text-muted-foreground",
  wave: "absolute top-0 left-0 max-w-none text-primary [image-rendering:pixelated]",
  says: "relative bg-card px-3.5 py-1.5",
  summary: "flex flex-wrap items-baseline gap-x-6.5 gap-y-1 px-5 pt-4 pb-3",
  status:
    "text-[2.75rem] leading-none font-medium tracking-[-0.045em] tabular-nums",
  facts:
    "ml-auto flex gap-6.5 font-mono text-xs text-muted-foreground tabular-nums",
  time: "px-5 pb-3.5",
  bar: "flex h-3 gap-0.5",
  part: "block min-w-0.75",
  legend:
    "mt-2 flex flex-wrap gap-x-4.5 text-xs text-muted-foreground tabular-nums",
  sign: "mr-1.5 inline-block h-2 w-3",
  headers: "border-t border-border px-5 py-2.5 text-xs",
  headersTitle: cx(
    FOCUS_INSIDE,
    "w-fit cursor-pointer text-muted-foreground hover:text-foreground",
  ),
  header:
    "mt-1 grid grid-cols-[minmax(5rem,2fr)_minmax(0,5fr)] gap-x-4 font-mono leading-5",
  headerName: "text-muted-foreground [overflow-wrap:anywhere]",
  headerValue: "[overflow-wrap:anywhere]",
  body: cx(
    "min-h-0 flex-1 overflow-auto border-t border-border px-5 pt-3 pb-6",
    FOCUS_INSIDE,
    SCROLLS,
  ),
  rows: "min-w-max font-mono text-xs leading-6",
  row: "relative flex",
  /** A line for each level that the row is in. */
  inside: (depth: number) => ({
    width: `${depth * STEP}rem`,
    backgroundImage:
      "linear-gradient(to right, transparent 5px, var(--border) 5px 6px, transparent 6px)",
    backgroundSize: `${STEP}rem 100%`,
  }),
  fold: cx(
    FOCUS_INSIDE,
    "flex cursor-pointer items-baseline text-left [&_svg]:mr-0.5 [&_svg]:size-3 [&_svg]:shrink-0 [&_svg]:self-center [&_svg]:text-muted-foreground",
  ),
  leaf: "pl-3.5",
  holds: "text-muted-foreground",
  long: "max-w-[80ch] whitespace-pre-wrap [overflow-wrap:anywhere]",
  more: cx(LINK, "mt-3 font-sans"),
  text: cx(
    "font-mono text-xs leading-5.5 whitespace-pre-wrap [overflow-wrap:anywhere]",
  ),
};

export const PART = {
  connect: "bg-muted-foreground",
  wait: cx(SOLID_FAINT, "bg-foreground/85"),
  receive: "bg-foreground/85",
} as const;
