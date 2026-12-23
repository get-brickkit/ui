import { cx, FOCUS, panelClass, skeletonClass } from "./styles";

export const schemaClass = {
  root: cx(panelClass, "px-4 py-5 text-[0.8125rem] sm:px-6"),
  rows: "mt-2",
  row: "border-t border-border py-3 first:border-t-0",
  /** Up to where a phone still has room. */
  inside: (depth: number) => ({
    marginLeft: `${Math.min(depth, 6) * 1.25}rem`,
  }),
  names: "flex min-w-0 flex-wrap items-baseline gap-x-2",
  fold: cx(
    FOCUS,
    "inline-flex cursor-pointer items-center gap-1.5 text-left [&_svg]:size-3 [&_svg]:shrink-0 [&_svg]:text-muted-foreground",
  ),
  name: "font-mono text-xs leading-5 [overflow-wrap:anywhere]",
  type: "text-xs text-muted-foreground [overflow-wrap:anywhere]",
  required: "text-xs text-destructive",
  about:
    "mt-0.5 max-w-[60ch] text-pretty text-muted-foreground [overflow-wrap:anywhere]",
  facts: "mt-0.5 text-xs text-muted-foreground [overflow-wrap:anywhere]",
  loading: cx(skeletonClass, "h-3"),
};
