import { ENTER } from "./styles";

export const approvalClass = {
  root: "flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-card p-4 text-sm text-card-foreground",
  open: "border-brick-waiting bg-brick-waiting/5",
  header: "flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1",
  title: "min-w-0 basis-full font-medium [overflow-wrap:anywhere]",
  name: "min-w-0 font-mono text-xs text-muted-foreground [overflow-wrap:anywhere]",
  risk: "inline-flex items-center gap-1 text-xs [&_svg]:size-3.5",
  highRisk: "font-medium text-destructive",
  otherRisk: "text-muted-foreground",
  summary: "[overflow-wrap:anywhere]",
  // What is being approved can always be read in full, by scrolling here.
  arguments: "max-h-56 overflow-y-auto @max-md:max-h-32",
  actions: "grid grid-cols-2 gap-2",
  reason: "col-span-2",
  /** Tall enough for a thumb on a phone, and no taller than it needs elsewhere. */
  decision: "h-11 w-full md:h-9 pointer-coarse:h-11",
  message: "min-h-4 text-xs tabular-nums [overflow-wrap:anywhere]",
  calm: "text-muted-foreground",
  error: "text-destructive",
  record: `flex min-w-0 items-start gap-2 border-b border-border px-4 py-2.5 text-sm ${ENTER}`,
  recordText: "min-w-0 flex-1 leading-5 [overflow-wrap:anywhere]",
  recordTime: "text-xs text-muted-foreground tabular-nums",
};
