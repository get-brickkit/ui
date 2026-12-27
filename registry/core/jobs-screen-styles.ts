/** The screen fits the box it is in, and not the window. */
export const jobsScreenClass = {
  root: "@container overflow-clip rounded-lg border border-border bg-border",
  grid: "grid gap-px [&>*]:min-w-0 [&>*]:bg-card @5xl:grid-cols-[minmax(0,1fr)_26.25rem]",
  wide: "@5xl:col-span-2",
  head: "px-4 pt-11 pb-3 @3xl:px-8 @3xl:pt-16 @3xl:pb-5",
  /** Room for what it can say, so the queues stay where they are. */
  title:
    "min-h-[2lh] text-[clamp(2.375rem,6.4cqi,5.5rem)] leading-none font-medium tracking-[-0.055em] text-balance [overflow-wrap:anywhere] @3xl:min-h-[clamp(2.375rem,6.4cqi,5.5rem)] @3xl:data-long:text-[clamp(1.1875rem,3.2cqi,2.75rem)]",
  text: "mt-5.5 min-h-[4lh] max-w-[42em] text-base leading-6 text-pretty text-muted-foreground tabular-nums [overflow-wrap:anywhere] @xl:min-h-[3lh] @3xl:text-lg @3xl:leading-6.75",
  /** Its place is always there, so a refusal does not move the queues. */
  refused:
    "mt-3 min-h-10 text-sm leading-5 text-destructive [overflow-wrap:anywhere] @3xl:min-h-5",
  /** The failures are above the schedule, beside the jobs. */
  side: "flex flex-col gap-px bg-border! [&>*]:bg-card [&>:last-child]:flex-1",
};
export const BARE = "rounded-none border-0";
export const ON_ROW = "rounded-none border-0 bg-transparent";
