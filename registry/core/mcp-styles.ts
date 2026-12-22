import { cx, FOCUS, panelClass } from "./styles";

export const mcpClass = {
  root: cx(panelClass, "@container"),
  layout: "grid grid-cols-1 @2xl:grid-cols-[minmax(13rem,1fr)_minmax(0,2.4fr)]",
  servers:
    "flex min-w-0 flex-col divide-y divide-border border-b border-border @2xl:border-r @2xl:border-b-0",
  server: "flex min-w-0 flex-col gap-1 p-3",
  serverHead:
    "flex min-h-7 flex-wrap items-center justify-between gap-x-3 gap-y-1",
  serverName: "min-w-0 text-sm font-medium [overflow-wrap:anywhere]",
  serverMessage: "text-xs text-muted-foreground [overflow-wrap:anywhere]",
  serverActions: "flex flex-wrap gap-2 pt-1",
  tools: "-mx-1.5 flex flex-col",
  tool: cx(
    FOCUS,
    "w-full min-w-0 cursor-pointer rounded-md px-1.5 py-1.5 text-left font-mono text-xs [overflow-wrap:anywhere] text-muted-foreground hover:bg-accent hover:text-accent-foreground aria-[current=true]:bg-accent aria-[current=true]:font-medium aria-[current=true]:text-accent-foreground",
  ),
  panel: "flex min-w-0 flex-col gap-4 p-4",
  toolHead: "flex min-w-0 flex-col gap-1",
  toolName: "font-mono text-sm font-medium [overflow-wrap:anywhere]",
  description:
    "max-h-40 max-w-prose overflow-y-auto text-sm whitespace-pre-wrap text-muted-foreground [overflow-wrap:anywhere]",
  hints: "flex flex-wrap gap-x-4 text-xs text-muted-foreground",
  modeRow: "flex min-h-7 flex-wrap items-center justify-between gap-2",
  form: "flex min-w-0 flex-col gap-4",
  field: "flex min-w-0 flex-col gap-1.5",
  checkRow: "flex items-center gap-2",
  submitRow: "flex flex-wrap items-center gap-3",
  json: "min-h-28 font-mono text-xs",
  result: "flex min-w-0 flex-col gap-2 border-t border-border pt-3",
  resultHead: "flex min-h-7 items-center justify-between gap-3",
};
