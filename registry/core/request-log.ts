import type { ApiRequest, RequestSort } from "./requests";

/** What a list showed when somebody began to read it. */
export type HeldList = {
  readonly list: readonly ApiRequest[];
  readonly sort: RequestSort;
  readonly resetKey: unknown;
};

/** Another order or other filters are another list. */
export const isSameList = (held: HeldList, latest: HeldList): boolean =>
  held.sort === latest.sort && Object.is(held.resetKey, latest.resetKey);

/** What a row says that ran when it left the list, and may have ended since. */
export const LEFT_TEXT = "No longer in this list";

/** The rows to show, and how many requests are new since the list is held. */
export function listRows(
  latest: readonly ApiRequest[],
  held: readonly ApiRequest[] | null,
): {
  rows: readonly ApiRequest[];
  fresh: number;
  /** Rows that ran when they left the list. Nobody knows if they still do. */
  left: ReadonlySet<string>;
} {
  if (!held) return { rows: latest, fresh: 0, left: new Set() };
  const known = new Set(held.map((each) => each.id));
  const now = new Map(latest.map((each) => [each.id, each]));
  return {
    // A request that finishes does so in its place.
    rows: held.map((each) => now.get(each.id) ?? each),
    fresh: latest.reduce(
      (count, each) => count + (known.has(each.id) ? 0 : 1),
      0,
    ),
    left: new Set(
      held
        .filter((each) => each.durationMs === null && !now.has(each.id))
        .map((each) => each.id),
    ),
  };
}

/** Bars are drawn against the longest request, and at least against this. */
const SHORTEST_SCALE = 300;
const DAY = 86_400_000;
/** The room that a time needs with its date. */
export const DATED = { "--time": "7.5rem" };

/** What all rows have in common: the scale of the bars, and what a time says. */
export function logScale(rows: readonly ApiRequest[]): {
  longest: number;
  /** Over more than a day, a time needs its date. */
  dated: boolean;
} {
  let longest = SHORTEST_SCALE;
  let first = Infinity;
  let last = -Infinity;
  for (const { durationMs, startedAt } of rows) {
    longest = Math.max(longest, durationMs ?? 0);
    first = Math.min(first, startedAt);
    last = Math.max(last, startedAt);
  }
  return { longest, dated: last - first > DAY };
}
