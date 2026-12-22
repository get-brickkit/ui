import { FOCUS, cx, panelClass } from "./styles";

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
