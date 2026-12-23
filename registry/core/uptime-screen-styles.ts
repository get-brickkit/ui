/** The screen fits the box it is in, and not the window. */
export const uptimeScreenClass = {
  root: "@container overflow-clip rounded-lg border border-border bg-border",
  grid: "grid gap-px [&>*]:min-w-0 [&>*]:bg-card @5xl:grid-cols-[minmax(0,1fr)_26.25rem]",
  status: "@5xl:col-span-2",
};
export const BARE = "rounded-none border-0";
export const ON_ROW = "rounded-none border-0 bg-transparent pt-1.5!";
