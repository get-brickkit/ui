import { expect, it } from "vitest";
import { ditherMaskStyle, fillStyle } from "@/lib/dither";
import { fade, hatched, texture } from "~registry/core/dither";

// The React items use dithercn's engine, and the Effect ones use ours.
it.each([
  ["filter bars", texture(0.5), ditherMaskStyle(0.5)],
  [
    "waiting spans",
    texture(0.36, 8),
    ditherMaskStyle(0.36, { matrix: "bayer8" }),
  ],
  ["missing data", hatched, fillStyle("hatched")],
  [
    "calm traffic",
    fade(0.86, 0.14, 86),
    fillStyle("gradient", {
      edge: "top",
      from: 0.86,
      to: 0.14,
      length: 86,
      matrix: "bayer8",
    }),
  ],
  [
    "the space under a line",
    fade(0.7, 0, 19),
    fillStyle("gradient", {
      edge: "top",
      from: 0.7,
      to: 0,
      length: 19,
      matrix: "bayer8",
    }),
  ],
])("draws %s like dithercn", (_, ours, theirs) => {
  expect({ maskRepeat: "repeat", ...theirs }).toMatchObject(ours);
});
