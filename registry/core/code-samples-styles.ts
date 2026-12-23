import { CODE_COLOURS, SCROLLS } from "./api-styles";
import { cx, FOCUS_INSIDE, panelClass } from "./styles";

export const sampleClass = {
  root: cx(panelClass, CODE_COLOURS, "flex flex-col overflow-hidden"),
  /** As wide as the longest name, so nothing moves with another language. */
  language: "mr-auto w-28",
  code: cx(
    "[tab-size:2] min-h-0 flex-1 overflow-auto px-5 py-3.5 font-mono text-xs leading-5.5 whitespace-pre",
    FOCUS_INSIDE,
    SCROLLS,
  ),
};
