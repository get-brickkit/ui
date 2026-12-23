import { cx, panelClass, skeletonClass, TONE_TEXT } from "./styles";
import type { Tone } from "./tone";

export const bannerClass = {
  root: cx(panelClass, "@container relative overflow-clip"),
  field: "absolute inset-0 overflow-hidden",
  /** The dots and nothing else are in the colour of the state. */
  dots: (tone: Tone) => cx("block", TONE_TEXT[tone]),
  words:
    "relative flex min-h-74 flex-col justify-center px-4 py-14 @3xl:min-h-90 @3xl:px-8 @3xl:py-22",
  headline:
    "max-w-[11em] text-[max(1.5rem,min(clamp(2.75rem,8.4cqw,7.5rem),92cqw/var(--longest,8)/0.55))] leading-[0.92] font-medium tracking-[-0.055em] text-balance [overflow-wrap:anywhere]",
  after:
    "mt-5 max-w-[32em] text-[1.0625rem] leading-[1.45] text-pretty text-muted-foreground [overflow-wrap:anywhere] @3xl:mt-6.5 @3xl:text-[1.1875rem]",
  since: "font-medium whitespace-nowrap text-foreground tabular-nums",
  loadingHeadline: cx(skeletonClass, "h-[0.92em] w-[7em] max-w-full"),
  loadingAfter: cx(skeletonClass, "h-5 w-80 max-w-full"),
};
/** The longest word, so the headline gets small enough for it. */
export const longestWord = (text: string): number =>
  text.split(/\s+/).reduce((most, word) => Math.max(most, word.length), 1);
