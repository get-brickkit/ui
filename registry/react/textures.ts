import type { CSSProperties } from "react";
import { fillStyle } from "@/lib/dither";

const calm = fillStyle("gradient", {
  edge: "top",
  from: 0.86,
  to: 0.14,
  length: 86,
  matrix: "bayer8",
});
/**
 * Dense at the top, and thinner below, however tall the bar is. A chart sets it
 * once, for `CALM` and `CALM_AREA` in `core/chart-styles.ts`.
 */
export const calmTexture = {
  "--calm-image": calm.maskImage,
  "--calm-position": calm.maskPosition,
  "--calm-repeat": calm.maskRepeat,
  "--calm-size": calm.maskSize,
} as CSSProperties;

const { backgroundColor: _, ...lines } = fillStyle("hatched");
/** Diagonal lines, for what nobody recorded. */
export const hatched = lines;
