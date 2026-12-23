import { cx, panelClass, skeletonClass } from "./styles";

export const filterClass = {
  root: cx(panelClass, "px-4 py-5 @container sm:px-6"),
  search: "my-3 text-[0.8125rem]",
  group: "mt-3.5 min-w-0",
  legend: "mb-1 text-xs text-muted-foreground",
  option:
    "group/option relative flex min-h-8.5 cursor-pointer items-center gap-2.5 pb-1.5 text-[0.8125rem] pointer-coarse:min-h-11",
  name: "min-w-0 truncate",
  count:
    "ml-auto pl-2 text-muted-foreground tabular-nums group-hover/option:text-foreground group-data-chosen/option:text-foreground",
  bar: "absolute bottom-0 left-0 h-1.5 bg-muted-foreground/75 transition-[width] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover/option:bg-foreground/85 group-data-chosen/option:bg-foreground/85 motion-reduce:transition-none",
  loading: cx(skeletonClass, "h-3.5"),
};

/** Options of a group before "Show more". */
export const OPTIONS_AT_ONCE = 8;
