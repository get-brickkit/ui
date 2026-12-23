import type { ComponentType } from "react";
import type { Example } from "../../examples/define";

export type Screen = ComponentType<{ paused?: boolean; className?: string }>;

const kits = import.meta.glob<Example<object>>("../../examples/*-kit.tsx", {
  import: "default",
});

/** The screen of a kit, which nobody downloads who does not look at it. */
export const loadScreen = async (kit: string): Promise<Screen> =>
  (await kits[`../../examples/${kit}.tsx`]!()).View as Screen;
