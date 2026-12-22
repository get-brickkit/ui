import { FOCUS, cx, panelClass } from "./styles";

export const toolCallClass = {
  root: panelClass,
  trigger: cx(
    FOCUS,
    "group flex w-full min-w-0 cursor-pointer items-center gap-2 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-accent/60 active:bg-accent motion-reduce:transition-none",
  ),
  chevron:
    "size-4 shrink-0 text-muted-foreground transition-transform duration-150 group-data-open:rotate-90 motion-reduce:transition-none",
  title: "min-w-0 flex-1 truncate font-medium",
  duration:
    "min-w-14 shrink-0 text-right text-xs text-muted-foreground tabular-nums",
  body: "px-4 pt-1 pb-4",
  detail: "flex min-w-0 flex-col gap-4 text-sm",
  head: "flex min-w-0 flex-col gap-1.5",
  fullTitle: "font-medium [overflow-wrap:anywhere]",
  facts: "flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1",
  name: "min-w-0 font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]",
  headDuration: "text-xs text-muted-foreground tabular-nums",
  sectionTitle: "text-xs leading-7 font-medium text-muted-foreground",
  approval: "[overflow-wrap:anywhere]",
  attempts: "flex flex-col gap-2",
  attempt: "flex min-w-0 flex-col gap-0.5",
  attemptHead: "flex items-center justify-between gap-3",
  // Lines up with the words of the status above it, past its icon.
  attemptError:
    "pl-5 font-mono text-xs text-destructive [overflow-wrap:anywhere]",
};
