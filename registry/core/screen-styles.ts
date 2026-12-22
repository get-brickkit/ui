import { cx, panelClass } from "./styles";

export const screenClass = {
  root: cx(panelClass, "@container flex flex-col overflow-clip bg-background"),
  header: "flex flex-col gap-0.5 border-b border-border px-4 pt-3 pb-1.5",
  headerRow: "flex flex-wrap items-center gap-x-4 gap-y-1",
  title: "min-w-0 flex-1 basis-48 truncate text-base font-medium",
  facts: "flex flex-wrap items-center gap-x-4 gap-y-1",
  elapsed: "min-w-12 text-xs text-muted-foreground tabular-nums",
  // Always there, so a dropped connection does not push the page down.
  messageRow: "flex min-h-5 items-center justify-between gap-3",
  message: "min-w-0 text-xs text-muted-foreground [overflow-wrap:anywhere]",
  reconnect: "shrink-0",
  pinned:
    "sticky top-0 z-10 flex flex-col gap-2 border-b border-border bg-background px-4 py-3",
  body: "grid min-w-0 grid-cols-1 @3xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]",
  timeline: "min-w-0 border-b border-border p-2 @3xl:border-r @3xl:border-b-0",
  detail: "min-w-0 p-4 outline-none",
  detailHead: "mb-2 flex h-7 items-center justify-between gap-2",
  text: "max-w-prose text-sm leading-relaxed whitespace-pre-wrap text-foreground [overflow-wrap:anywhere]",
};
