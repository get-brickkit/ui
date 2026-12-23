import { fade } from "../core/dither";

const calm = fade(0.86, 0.14, 86);
/**
 * Dense at the top, and thinner below, however tall the bar is. A chart sets it
 * once, for `CALM` and `CALM_AREA` in `core/chart-styles.ts`.
 */
export const calmTexture = {
  "--calm-image": calm.maskImage,
  "--calm-position": calm.maskPosition,
  "--calm-repeat": calm.maskRepeat,
  "--calm-size": calm.maskSize,
};
