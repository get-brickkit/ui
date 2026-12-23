import { formatDate } from "./format";
import { foldLines, type LogLine, type LogRow } from "./logs";
import {
  drawnRows,
  NOT_READING,
  readList,
  viewOf,
  type Reading,
  type RowSizes,
} from "./long-list";
import { ROW, ROWS_AT_ONCE } from "./log-stream-styles";

export type HeldLines = {
  readonly list: readonly LogLine[];
  readonly all: readonly LogLine[];
  readonly resetKey: unknown;
};

export type StreamReading = Reading<HeldLines> & {
  /** Lines after this moment are new, and arrive in colour. */
  readonly seen: number;
  readonly resetKey: unknown;
  readonly row: number;
  readonly openHeight: number;
  readonly limit: number;
};
export const STREAM_AT_REST: StreamReading = {
  ...NOT_READING,
  seen: Infinity,
  resetKey: undefined,
  row: ROW,
  openHeight: 0,
  limit: ROWS_AT_ONCE,
};

const newestOf = ({ list }: HeldLines) => list[0]?.at ?? -Infinity;

/** Holds still while somebody reads or has a line open. The same object when nothing changed. */
export function readStream(
  was: StreamReading,
  latest: HeldLines,
  openId: string | null,
): StreamReading {
  const { resetKey } = latest;
  const isOther = !Object.is(was.resetKey, resetKey);
  const { list } = (!isOther && was.held) || latest;
  const next = readList(
    was,
    latest,
    (held) => Object.is(held.resetKey, resetKey),
    // A filter can leave out the line that is open.
    openId !== null && list.some(({ id }) => id === openId),
  );
  const seen = next.held
    ? newestOf(next.held)
    : isOther || was.seen === Infinity
      ? newestOf(latest)
      : was.seen;
  if (next === was && seen === was.seen && !isOther) return was;
  const limit = isOther ? ROWS_AT_ONCE : was.limit;
  return { ...was, ...next, seen, resetKey, limit };
}

export function streamRows(
  latest: readonly LogLine[],
  held: readonly LogLine[] | null,
  openId: string | null,
  limit: number,
): {
  rows: LogRow[];
  fresh: number;
  /** The row that is open, or -1. */
  open: number;
  left: number;
} {
  const all = foldLines(held ?? latest, openId);
  let fresh = 0;
  if (held) {
    const known = new Set(held.map(({ id }) => id));
    for (const { id } of latest) if (!known.has(id)) fresh++;
  }
  const open =
    openId === null ? -1 : all.findIndex(({ line }) => line.id === openId);
  // One that is open from the start can be further down.
  const count = Math.max(limit, open + 1);
  return {
    rows: all.slice(0, count),
    fresh,
    open,
    left: all.slice(count).reduce((sum, { times }) => sum + times, 0),
  };
}

export const sizesOf = (
  { row, openHeight }: Pick<StreamReading, "row" | "openHeight">,
  open: number,
): RowSizes => ({
  row,
  open: open < 0 ? null : { index: open, height: openHeight },
});

export function placeRows(
  { view }: Pick<StreamReading, "view">,
  length: number,
  open: number,
  focused: number,
): {
  start: number;
  /** The ones from `start` to `end`, one below the other, and what is apart from them. */
  drawn: Array<{ index: number; apart: boolean }>;
  tabStop: number;
} {
  const [start, wanted] = drawnRows(view, length);
  const end = Math.min(length, wanted);
  // Out of view these two stay, so the focus and what is open are not lost.
  const apart = [...new Set([open, focused])]
    .filter((index) => index >= 0 && index < length)
    .filter((index) => index < start || index >= end);
  return {
    start,
    drawn: [
      ...Array.from({ length: end - start }, (_, at) => ({
        index: start + at,
        apart: false,
      })),
      ...apart.map((index) => ({ index, apart: true })),
      // A row that comes into view stays the element it is, with its focus.
    ].sort((a, b) => a.index - b.index),
    // One stop for Tab: where somebody is, or what is open, or the first in view.
    tabStop:
      focused >= 0
        ? focused
        : open >= 0
          ? open
          : Math.min(view.first, length - 1),
  };
}

export const rowsHigh = (rows: number, more = 0): string =>
  `calc(var(--row) * ${rows} + ${more}px)`;
export const topOf = (index: number, open: number, openHeight: number) =>
  rowsHigh(index, open >= 0 && index > open ? openHeight : 0);

// Times. Only call these in the browser.

export const millisOf = (at: number): string =>
  `.${String(Math.floor(at) % 1000).padStart(3, "0")}`;
export const momentText = (at: number): string =>
  `${formatDate(at)}${millisOf(at)}`;

export function lineOf(target: EventTarget | null): number | null {
  const row =
    target instanceof Element && target.closest<HTMLElement>("[data-line]");
  return row ? Number(row.dataset.line) : null;
}

export type ListBox = {
  /** How much of it is above the window, and how high the window is. */
  readonly top: number;
  readonly height: number;
  readonly row: number;
  readonly openHeight: number;
};

export function measured(
  was: StreamReading,
  box: ListBox,
  open: number,
): StreamReading {
  const { row, openHeight } = box;
  const view = viewOf(box, was.view, sizesOf(box, open));
  return view === was.view && row === was.row && openHeight === was.openHeight
    ? was
    : { ...was, view, row, openHeight };
}

/** The list never scrolls by itself, so a wheel or a finger on it moves the page. */
export function watchList(
  list: HTMLElement,
  report: (box: ListBox) => void,
): () => void {
  const send = () =>
    report({
      top: Math.max(0, -list.getBoundingClientRect().top),
      height: innerHeight,
      row: parseFloat(getComputedStyle(list).getPropertyValue("--row")) || ROW,
      openHeight:
        list.querySelector<HTMLElement>("[data-open]")?.offsetHeight ?? 0,
    });
  const observer = new ResizeObserver(send);
  observer.observe(list);
  let open: Element | null = null;
  const follow = () => {
    const now = list.querySelector("[data-open]");
    if (now === open) return;
    if (open) observer.unobserve(open);
    if (now) observer.observe(now);
    open = now;
    send();
  };
  const changes = new MutationObserver(follow);
  changes.observe(list, { childList: true, subtree: true });
  follow();
  // A box around it can scroll as well, and that does not bubble.
  const options = { capture: true, passive: true };
  addEventListener("scroll", send, options);
  addEventListener("resize", send);
  return () => {
    observer.disconnect();
    changes.disconnect();
    removeEventListener("scroll", send, options);
    removeEventListener("resize", send);
  };
}

export type ListGoal = {
  readonly id: number;
  readonly top: boolean;
  readonly by: number;
  readonly focus: number | null;
};
export const NO_GOAL: ListGoal = { id: 0, top: false, by: 0, focus: null };

/** Another row opens, and the one above it closes. What was pressed stays where it is. */
export const keepPlace = (
  index: number,
  { openHeight }: Pick<StreamReading, "openHeight">,
  open: number,
): number => (open >= 0 && open < index ? -openHeight : 0);

export function showTop(element: HTMLElement): void {
  const margin = parseFloat(getComputedStyle(element).scrollMarginTop) || 0;
  if (element.getBoundingClientRect().top >= margin) return;
  element.scrollIntoView({ block: "start", behavior: "instant" });
}

function scrollerOf(element: HTMLElement): Element {
  for (let box = element.parentElement; box; box = box.parentElement) {
    const { overflowY } = getComputedStyle(box);
    if (/auto|scroll/.test(overflowY) && box.scrollHeight > box.clientHeight) {
      return box;
    }
  }
  return document.scrollingElement!;
}

export function reachGoal(list: HTMLElement, goal: ListGoal): void {
  if (goal.top) showTop(list);
  if (goal.by !== 0) {
    scrollerOf(list).scrollBy({ top: goal.by, behavior: "instant" });
  }
  const row =
    goal.focus !== null &&
    list.querySelector<HTMLElement>(`[data-line="${goal.focus}"]`);
  if (!row) return;
  // On its own the focus would bring the row to the middle of the window.
  row.focus({ preventScroll: true });
  row.scrollIntoView({ block: "nearest", behavior: "instant" });
}

/** A button can go away with what it was for. The box takes the focus then, so the keys go on from here. */
export function keepFocus(box: HTMLElement): () => void {
  let last: Element | null = null;
  const enter = ({ target }: FocusEvent) => (last = target as Element);
  const leave = ({ target }: FocusEvent) =>
    // An element that is taken away can say that it lost the focus, too.
    queueMicrotask(() => {
      if (last === target && last?.isConnected) last = null;
    });
  const observer = new MutationObserver(() => {
    if (!last || last.isConnected) return;
    last = null;
    if (document.activeElement === document.body) {
      box.focus({ preventScroll: true });
    }
  });
  box.addEventListener("focusin", enter);
  box.addEventListener("focusout", leave);
  observer.observe(box, { childList: true, subtree: true });
  return () => {
    observer.disconnect();
    box.removeEventListener("focusin", enter);
    box.removeEventListener("focusout", leave);
  };
}

export function walkIntoLines(root: HTMLElement): () => void {
  const listen = (event: KeyboardEvent) => {
    const { key, altKey, ctrlKey, metaKey, shiftKey, target } = event;
    if (altKey || ctrlKey || metaKey || shiftKey || event.defaultPrevented) {
      return;
    }
    const search = root.querySelector("input");
    const to =
      key === "ArrowDown" && target === search
        ? root.querySelector<HTMLElement>('[data-line][tabindex="0"]')
        : key === "ArrowUp" && lineOf(target) === 0
          ? search
          : null;
    if (!to) return;
    event.preventDefault();
    to.focus();
  };
  root.addEventListener("keydown", listen);
  return () => root.removeEventListener("keydown", listen);
}
