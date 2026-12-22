import { cx, panelClass } from "./styles";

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
