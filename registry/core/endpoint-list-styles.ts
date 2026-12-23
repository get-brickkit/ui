import { CODE_COLOURS, SCROLLS } from "./api-styles";
import { cx, panelClass, skeletonClass } from "./styles";

export const endpointClass = {
  root: cx(
    panelClass,
    CODE_COLOURS,
    "flex flex-col overflow-hidden text-[0.8125rem]",
  ),
  find: "relative shrink-0 border-b border-border",
  search:
    "h-12 w-full min-w-0 bg-transparent pr-12 pl-5 text-foreground outline-none placeholder:text-muted-foreground focus:shadow-[inset_0_-1px_var(--primary)] [&::-webkit-search-cancel-button]:appearance-none",
  /** It says how to get here, so it goes once somebody is. */
  key: "pointer-events-none absolute top-3.5 right-4 peer-focus:hidden peer-[:not(:placeholder-shown)]:hidden",
  list: cx("min-h-0 flex-1 overflow-y-auto pb-6", SCROLLS),
  group:
    "flex justify-between gap-4 px-5 pt-4 pb-1.5 text-xs text-muted-foreground [&>:first-child]:min-w-0 [&>:first-child]:[overflow-wrap:anywhere]",
  endpoint:
    "grid w-full cursor-pointer grid-cols-[3rem_minmax(0,1fr)] items-center gap-1.5 px-5 py-1.75 text-left font-mono text-xs leading-4.5 outline-none hover:bg-muted/50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring aria-[current]:bg-muted aria-[current]:shadow-[inset_2px_0_var(--primary)] pointer-coarse:py-3",
  path: "relative truncate",
  old: "line-through decoration-muted-foreground",
  title: "font-sans text-muted-foreground",
  found:
    "bg-transparent font-semibold text-inherit underline underline-offset-3",
  loading: cx(skeletonClass, "h-3"),
};
