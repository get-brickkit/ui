/** The screen fits the box it is in, and not the window. */
export const requestsScreenClass = {
  root: "@container overflow-hidden rounded-lg border border-border bg-border",
  /** The gaps between the panels are the lines. */
  grid: "grid gap-px @5xl:grid-cols-12 [&>*]:min-w-0 [&>*]:bg-card",
  traffic: "min-h-105 @5xl:col-span-12 @5xl:min-h-115",
  log: "@5xl:col-span-9",
  filters: "@5xl:col-span-3",
  /** As high as a long trace, so choosing a request moves nothing. */
  trace: "min-h-107.5 @5xl:col-span-8",
  details: "min-h-107.5 @5xl:col-span-4",
  card: "@5xl:col-span-4",
};
/** The lines between the panels are the only frames. */
export const BARE = "rounded-none border-0";
