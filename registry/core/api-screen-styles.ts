import { SCROLLS } from "./api-styles";
import { cx } from "./styles";

/** The screen fits the box it is in, and not the window. */
export const apiScreenClass = {
  root: "@container rounded-lg border border-border bg-border",
  /** The gaps between the panels are the lines. */
  grid: "grid gap-px [&>*]:min-w-0 [&>*]:bg-card @5xl:h-211 @5xl:grid-cols-[17rem_minmax(0,1fr)_minmax(0,1fr)]",
  endpoints: "max-h-75 min-h-0 @5xl:max-h-none",
  /** Where the form scrolls by itself, Send stays at its bottom edge. */
  form: cx(
    "min-h-0 @5xl:overflow-y-auto @5xl:[&_footer]:sticky @5xl:[&_footer]:bottom-0 @5xl:[&_footer]:z-10",
    SCROLLS,
  ),
  answer: "flex min-h-0 flex-col",
  code: "@5xl:max-h-[46%] @5xl:shrink-0",
  response: "min-h-105 flex-1 border-t! border-border @5xl:min-h-0",
};
/** The lines between the panels are the only frames. */
export const BARE = "rounded-none border-0";
