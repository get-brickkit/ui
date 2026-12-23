import { cx, FOCUS } from "./styles";

/** The screen fits the box it is in, and not the window. */
export const logsScreenClass = {
  root: "@container scroll-mt-(--brick-top,0px) overflow-clip rounded-lg border border-border bg-border",
  /** The gaps between the panels are the lines. */
  grid: "grid gap-px [&>*]:min-w-0 [&>*]:bg-card",
  find: "relative flex items-center gap-4.5 pr-4 focus-within:shadow-[inset_0_-1px_var(--primary)] @3xl:pr-8",
  search:
    "peer h-23 min-w-0 flex-1 bg-transparent pl-4 text-[1.75rem] font-medium tracking-[-0.04em] text-foreground outline-none placeholder:text-muted-foreground/70 @3xl:h-32 @3xl:pl-8 @3xl:text-[2.75rem] [&::-webkit-search-cancel-button]:appearance-none",
  live: cx(
    FOCUS,
    "relative flex shrink-0 cursor-pointer items-center justify-end gap-2 py-1.5 @3xl:min-w-18 text-[0.8125rem] whitespace-nowrap text-muted-foreground hover:text-foreground pointer-coarse:-mr-2 pointer-coarse:p-3.5",
  ),
  liveMark: "size-2.25 border border-primary bg-primary",
  pausedMark: "size-2.25 border border-muted-foreground",
  liveWord: "@max-3xl:sr-only",
  /** It says how to get here, so it goes once somebody is. */
  key: "order-last @max-3xl:hidden peer-focus:invisible peer-[:not(:placeholder-shown)]:invisible",
};
/** The lines between the panels are the only frames. */
export const BARE = "rounded-none border-0";
