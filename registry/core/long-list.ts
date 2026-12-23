/*
 * A list that is longer than its box and grows at its top. Only the rows in
 * view are in the page, and nothing moves while somebody reads it.
 */

/** How far down the list somebody is, and how many rows they see. */
export type LogView = { readonly first: number; readonly count: number };
/** The server does not know the height, so it draws enough for a tall list. */
export const FIRST_VIEW: LogView = { first: 0, count: 30 };

/** Whether somebody reads the list, and what it holds on to for them. */
export type Reading<Held> = {
  readonly view: LogView;
  readonly pointer: boolean;
  readonly keyboard: boolean;
  readonly held: Held | null;
};
export const NOT_READING: Reading<never> = {
  view: FIRST_VIEW,
  pointer: false,
  keyboard: false,
  held: null,
};

/**
 * Holds on to a list while somebody reads it, so a new row does not push the
 * others away. When `isSame` says that somebody asked for another list, it
 * takes the latest one again. It is the same object when nothing changed.
 */
export function readList<Held extends { readonly list: readonly unknown[] }>(
  reading: Reading<Held>,
  latest: Held,
  isSame: (held: Held, latest: Held) => boolean,
  /** Something else holds it still, like a row that is open. */
  busy = false,
): Reading<Held> {
  const { view, pointer, keyboard } = reading;
  if (!busy && !pointer && !keyboard && view.first === 0) {
    return reading.held === null ? reading : { ...reading, held: null };
  }
  const held =
    reading.held && isSame(reading.held, latest) ? reading.held : latest;
  // A list without rows is not in the page, so nobody is in it, and nothing
  // says that the pointer, the focus or the scroll place are gone.
  if (held.list.length === 0) return NOT_READING;
  return held === reading.held ? reading : { ...reading, held };
}

/** How tall the rows are, and what else takes room between them. */
export type RowSizes = {
  readonly row: number;
  /** A row that is open, and how tall what it opened is. */
  readonly open?: { readonly index: number; readonly height: number } | null;
};
/** Where a row starts, in pixels from the top of the list. */
export const rowTop = (index: number, { row, open }: RowSizes): number =>
  index * row + (open && index > open.index ? open.height : 0);

type Box = { readonly top: number; readonly height: number };

/** The same object when nothing changed, so nothing is drawn again. */
export function viewOf(box: Box, was: LogView, sizes: RowSizes): LogView {
  const { row, open } = sizes;
  const first =
    !open || box.top < (open.index + 1) * row
      ? Math.floor(box.top / row)
      : // Inside of what is open, its row counts as the first.
        Math.max(open.index, Math.floor((box.top - open.height) / row));
  const count = Math.ceil(box.height / row) + 1;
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
export function scrollToRow(index: number, box: Box, sizes: RowSizes): number {
  const top = rowTop(index, sizes);
  return top < box.top ? top : Math.max(box.top, top + sizes.row - box.height);
}

/** An id for the page, whatever characters the row's own id has. */
export const rowId = (list: string, row: string): string =>
  // JSON writes out half of a character pair, which cannot be encoded.
  `${list}-${encodeURIComponent(JSON.stringify(row))}`;
