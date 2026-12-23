import { ROW_HEIGHT } from "./request-log-styles";
import type { ApiRequest, RequestSort } from "./requests";

/** What a list showed when somebody began to read it. */
export type HeldList = {
  readonly list: readonly ApiRequest[];
  readonly sort: RequestSort;
  readonly resetKey: unknown;
};

/**
 * The list to hold on to while somebody reads, so a new row does not push the
 * others away. Another order or other filters take the latest list again.
 */
export function holdList(
  held: HeldList | null,
  holding: boolean,
  next: HeldList,
): HeldList | null {
  if (!holding) return null;
  return held?.sort === next.sort && Object.is(held.resetKey, next.resetKey)
    ? held
    : next;
}

/** The rows to show, and how many requests are new since the list is held. */
export function listRows(
  latest: readonly ApiRequest[],
  held: readonly ApiRequest[] | null,
): { rows: readonly ApiRequest[]; fresh: number } {
  if (!held) return { rows: latest, fresh: 0 };
  const known = new Set(held.map((each) => each.id));
  const now = new Map(latest.map((each) => [each.id, each]));
  return {
    // A request that finishes does so in its place.
    rows: held.map((each) => now.get(each.id) ?? each),
    fresh: latest.reduce(
      (count, each) => count + (known.has(each.id) ? 0 : 1),
      0,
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

/** How far down the list somebody is, and how many rows they see. */
export type LogView = { readonly first: number; readonly count: number };
/** The server does not know the height, so it draws enough for a tall list. */
export const FIRST_VIEW: LogView = { first: 0, count: 30 };
/** The same object when nothing changed, so nothing is drawn again. */
export function viewOf(
  box: { top: number; height: number },
  was: LogView,
): LogView {
  const first = Math.floor(box.top / ROW_HEIGHT);
  const count = Math.ceil(box.height / ROW_HEIGHT) + 1;
  return first === was.first && count === was.count ? was : { first, count };
}

/** Rows drawn above and below the ones in view. */
const EXTRA = 8;
/** The rows to put in the page, as the start and the end of a slice. */
export function drawnRows(
  { first, count }: LogView,
  length: number,
): [start: number, end: number] {
  const start = Math.max(0, Math.min(first, length - count) - EXTRA);
  return [start, start + count + EXTRA * 2];
}

/** The row that a key goes to, or null for a key that does not move. */
export function rowForKey(
  key: string,
  at: number,
  length: number,
  { count }: LogView,
): number | null {
  const page = Math.max(1, count - 2);
  const wanted = new Map([
    ["ArrowDown", at + 1],
    ["ArrowUp", at < 0 ? 0 : at - 1],
    ["PageDown", at + page],
    ["PageUp", at - page],
    ["Home", 0],
    ["End", length - 1],
  ]).get(key);
  return wanted === undefined
    ? null
    : Math.min(length - 1, Math.max(0, wanted));
}

/** Where to scroll to, so a row is in view. It moves no more than it has to. */
export function scrollToRow(
  row: number,
  box: { top: number; height: number },
): number {
  const top = row * ROW_HEIGHT;
  return top < box.top ? top : Math.max(box.top, top + ROW_HEIGHT - box.height);
}

/** An id for the page, whatever characters the request's own id has. */
export const rowId = (list: string, request: string): string =>
  `${list}-${encodeURIComponent(request)}`;
