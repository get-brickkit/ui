import { cx, FOCUS, panelClass } from "./styles";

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
  footer: "-my-1 flex items-start justify-between gap-3",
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
