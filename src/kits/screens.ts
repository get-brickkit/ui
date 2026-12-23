import type { ComponentType } from "react";
import { loadExample } from "@/lib/examples";

export type Screen = ComponentType<{ paused?: boolean; className?: string }>;

/** The screen of a kit, which nobody downloads who does not look at it. */
export const loadScreen = async (kit: string): Promise<Screen> =>
  (await loadExample(kit)).View as Screen;
