import { CODE_COLOURS, LINK } from "./api-styles";
import { cx, FOCUS, panelClass } from "./styles";

const INPUT =
  "w-full min-w-0 rounded-md border border-input bg-background font-mono text-xs text-foreground transition-colors placeholder:text-muted-foreground aria-invalid:border-destructive motion-reduce:transition-none pointer-coarse:text-base";

export const formClass = {
  root: cx(
    panelClass,
    CODE_COLOURS,
    "@container flex flex-col text-[0.8125rem]",
  ),
  head: "border-b border-border px-4 pt-7 pb-5.5 @lg:px-7",
  title:
    "text-[2.125rem] leading-[1.05] font-medium tracking-[-0.04em] text-balance [overflow-wrap:anywhere]",
  about:
    "mt-2.5 max-w-[34em] text-[0.9375rem] text-pretty text-muted-foreground [overflow-wrap:anywhere]",
  addressLine: "mt-4.5 flex flex-wrap items-center gap-x-4 gap-y-2",
  address: "mr-auto flex min-w-0 gap-2.5 font-mono text-[0.8125rem]",
  path: "min-w-0 [overflow-wrap:anywhere]",
  slot: "text-destructive",
  section: "border-b border-border px-4 py-5 @lg:px-7",
  sectionHead: "mb-1.5 flex min-h-7 items-center justify-between gap-3",
  sectionTitle: "font-medium",
  row: "-mx-2.5 grid items-start gap-x-5 gap-y-2 border-t border-border px-2.5 py-3 transition-colors duration-100 first-of-type:border-t-0 data-marked:bg-primary/6 data-marked:shadow-[inset_2px_0_var(--primary)] motion-reduce:transition-none @lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]",
  /** Each level is a step to the right, up to where a phone still has room. */
  nested: (depth: number) => ({
    marginLeft: `${Math.min(depth, 5) * 0.875 - 0.625}rem`,
  }),
  names: "flex min-w-0 flex-wrap items-baseline gap-x-2",
  name: "font-mono text-xs leading-5 [overflow-wrap:anywhere]",
  type: "text-xs text-muted-foreground [overflow-wrap:anywhere]",
  required: "text-xs text-destructive",
  hint: "mt-0.5 text-pretty text-muted-foreground [overflow-wrap:anywhere]",
  error: "mt-1 text-xs text-destructive [overflow-wrap:anywhere]",
  value: "flex min-w-0 flex-col items-start",
  line: "flex min-h-5 w-full items-center gap-3",
  input: cx(INPUT, FOCUS, "h-8.5 px-2.5"),
  area: cx(INPUT, FOCUS, "min-h-20 px-2.5 py-2 leading-5"),
  json: cx(INPUT, FOCUS, "mt-1.5 min-h-60 px-3 py-2.5 leading-5"),
  select: cx(
    INPUT,
    FOCUS,
    "h-8.5 cursor-pointer appearance-none pr-8 pl-2.5 data-empty:text-muted-foreground",
  ),
  pick: "relative w-full [&_svg]:pointer-events-none [&_svg]:absolute [&_svg]:top-2.5 [&_svg]:right-2.5 [&_svg]:size-3.5 [&_svg]:text-muted-foreground",
  switch: cx(
    FOCUS,
    "relative h-5 w-8.5 shrink-0 cursor-pointer rounded-md border border-input bg-background p-0.5 transition-colors before:absolute before:-inset-2 aria-checked:border-primary aria-checked:bg-primary motion-reduce:transition-none",
  ),
  thumb:
    "block size-3.5 rounded-sm bg-muted-foreground transition-transform duration-150 in-aria-checked:translate-x-3.5 in-aria-checked:bg-primary-foreground motion-reduce:transition-none",
  link: cx(
    LINK,
    "w-fit shrink-0 aria-disabled:cursor-default aria-disabled:opacity-50",
  ),
  foot: "-mt-px flex items-center gap-3 rounded-b-lg border-t border-border bg-card px-4 py-3.5 @lg:px-7",
  send: "h-10 gap-3 pr-2.5 pl-4.5 font-semibold",
};
