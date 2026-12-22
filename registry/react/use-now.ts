"use client";

import { useSyncExternalStore } from "react";
import { clock } from "../core/clock";

const never = () => () => {};
const unknown = () => null;

/**
 * The time in epoch milliseconds, moving while `active`. It is null on the
 * server and while the page hydrates, so both render the same text. `fixed`
 * replaces the clock, for tests and still previews.
 */
export function useNow(active: boolean, fixed?: number): number | null {
  const live = active && fixed === undefined;
  const now = useSyncExternalStore<number | null>(
    live ? clock.subscribe : never,
    live ? clock.getSnapshot : unknown,
    unknown,
  );
  return fixed ?? now;
}
