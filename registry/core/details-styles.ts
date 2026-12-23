import type { LogLevel } from "./requests";
import { cx, FOCUS, panelClass, skeletonClass } from "./styles";

/** Log lines before "Show more". */
export const LINES_AT_ONCE = 100;

export const detailsClass = {
  root: cx(panelClass, "@container px-4 py-5 sm:px-6"),
  status: "font-mono text-xs tabular-nums",
  facts: "mt-2 grid text-[0.8125rem]",
  fact: "flex min-h-8.5 items-center justify-between gap-4 border-b border-border py-1.5",
  name: "shrink-0 text-muted-foreground",
  value:
    "flex min-w-0 items-center gap-1 text-right font-mono text-xs tabular-nums [overflow-wrap:anywhere]",
  copy: "-my-1 -mr-1.5",
  error: "my-3.5 border-l-2 border-destructive pl-3 text-[0.8125rem]",
  errorTitle: "font-medium text-destructive [overflow-wrap:anywhere]",
  errorText: "[overflow-wrap:anywhere]",
  stack: "mb-3.5 text-xs",
  stackTitle: cx(
    FOCUS,
    "w-fit cursor-pointer text-muted-foreground hover:text-foreground",
  ),
  logs: "mt-3.5 mb-1 flex items-center justify-between text-xs text-muted-foreground",
  line: "grid grid-cols-[3.625rem_2.75rem_minmax(0,1fr)] gap-2 py-0.75 font-mono text-xs leading-4.5",
  time: "text-muted-foreground tabular-nums",
  message: "whitespace-pre-wrap [overflow-wrap:anywhere]",
  failed: "min-w-0 text-destructive [overflow-wrap:anywhere]",
  hint: "py-1 text-xs text-muted-foreground",
  loading: cx(skeletonClass, "h-3"),
};

export const LEVEL_TEXT: Record<LogLevel, string> = {
  debug: "text-muted-foreground",
  info: "text-muted-foreground",
  warn: "text-brick-waiting",
  error: "text-destructive",
};
