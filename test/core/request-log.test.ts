import { describe, expect, it } from "vitest";
import {
  drawnRows,
  FIRST_VIEW,
  NOT_READING,
  readList as readAny,
  rowForKey,
  rowId,
  rowTop,
  scrollToRow as scrollAny,
  viewOf as viewAny,
  type LogView,
  type Reading,
} from "~registry/core/long-list";
import {
  isSameList,
  listRows,
  logScale,
  type HeldList,
} from "~registry/core/request-log";
import { ROW_HEIGHT, SIZES } from "~registry/core/request-log-styles";
import type { ApiRequest } from "~registry/core/requests";

const readList = (reading: Reading<HeldList>, latest: HeldList) =>
  readAny(reading, latest, isSameList);
type Box = { top: number; height: number };
const viewOf = (box: Box, was: LogView) => viewAny(box, was, SIZES);
const scrollToRow = (row: number, box: Box) => scrollAny(row, box, SIZES);

const request = (id: string, more: Partial<ApiRequest> = {}): ApiRequest => ({
  id,
  startedAt: 0,
  durationMs: 10,
  method: "GET",
  route: "/",
  status: 200,
  ...more,
});
const ids = (list: readonly ApiRequest[]) => list.map(({ id }) => id).join("");

describe("holding still", () => {
  const next = (
    list: ApiRequest[],
    more: Partial<HeldList> = {},
  ): HeldList => ({
    list,
    sort: "newest",
    resetKey: null,
    ...more,
  });
  const before = next([request("b"), request("a", { durationMs: null })]);
  const later = next([request("c"), request("b"), request("a")]);
  const pointed = { ...NOT_READING, pointer: true };

  it("keeps the list while somebody reads, and lets go after", () => {
    const reading = readList(pointed, before);
    expect(reading.held).toBe(before);
    expect(readList(reading, later)).toBe(reading);
    expect(readList({ ...reading, pointer: false }, later).held).toBeNull();
    const scrolled = { ...NOT_READING, view: { first: 1, count: 9 } };
    expect(readList(scrolled, before).held).toBe(before);
    expect(readList(NOT_READING, before)).toBe(NOT_READING);
  });

  it("takes the latest list for another order or other filters", () => {
    const reading = readList(pointed, before);
    const sorted = next(later.list as ApiRequest[], { sort: "slowest" });
    expect(readList(reading, sorted).held).toBe(sorted);
    const filtered = next([request("b")], { resetKey: {} });
    expect(readList(reading, filtered).held).toBe(filtered);
  });

  it("forgets the reader with the last row, which leaves the page", () => {
    const deep = {
      ...readList(pointed, before),
      view: { first: 40, count: 9 },
    };
    const nothing = next([], { resetKey: {} });
    expect(readList(deep, nothing)).toBe(NOT_READING);
  });

  it("counts what is new, and finishes a request in its place", () => {
    const { rows, fresh, left } = listRows(later.list, before.list);
    expect(ids(rows)).toBe("ba");
    expect(rows[1]!.durationMs).toBe(10);
    expect(fresh).toBe(1);
    expect(left.size).toBe(0);
  });

  it("does not say that a request runs once it has left the list", () => {
    const { rows, left } = listRows([request("d")], before.list);
    // The rows stay, so nothing jumps. The finished one is still true.
    expect(ids(rows)).toBe("ba");
    expect([...left]).toEqual(["a"]);
  });
});

it("adds the date to the times over more than a day", () => {
  const day = 86_400_000;
  const over = (ms: number) =>
    logScale([request("a"), request("b", { startedAt: ms })]).dated;
  expect(over(day)).toBe(false);
  expect(over(day + 1)).toBe(true);
  expect(logScale([])).toEqual({ longest: 300, dated: false });
});

it("makes an id for the page from a broken character", () => {
  const ids = ["a\ud800", "a\ud801", "a\ufffd", "a\\ud800", "a b"];
  const made = ids.map((id) => rowId("log", id));
  expect(new Set(made).size).toBe(ids.length);
  expect(made.join("")).not.toMatch(/\s/);
});

describe("the rows in the page", () => {
  it("is the same object while the same rows are in view", () => {
    const view = viewOf({ top: 0, height: 340 }, FIRST_VIEW);
    expect(view).toEqual({ first: 0, count: 11 });
    expect(viewOf({ top: ROW_HEIGHT - 1, height: 340 }, view)).toBe(view);
    expect(viewOf({ top: ROW_HEIGHT, height: 340 }, view).first).toBe(1);
  });

  it("has some more at each end, and never starts after the last page", () => {
    expect(drawnRows({ first: 100, count: 10 }, 1000)).toEqual([92, 118]);
    expect(drawnRows({ first: 100, count: 10 }, 20)).toEqual([2, 28]);
    expect(drawnRows({ first: 0, count: 10 }, 3)[0]).toBe(0);
  });
});

describe("a list with a row that is open", () => {
  // Rows of ten pixels, and a hundred more under the third.
  const sizes = { row: 10, open: { index: 2, height: 100 } };
  const first = (top: number) =>
    viewAny({ top, height: 50 }, FIRST_VIEW, sizes).first;

  it("knows which row is at the top, also inside of what is open", () => {
    expect([0, 19, 29].map(first)).toEqual([0, 1, 2]);
    expect([30, 60, 129].map(first)).toEqual([2, 2, 2]);
    expect([130, 145].map(first)).toEqual([3, 4]);
  });

  it("scrolls to the rows below it", () => {
    expect(rowTop(2, sizes)).toBe(20);
    expect(rowTop(3, sizes)).toBe(130);
    expect(scrollAny(9, { top: 0, height: 50 }, sizes)).toBe(150);
  });
});

describe("keys", () => {
  const view = { first: 0, count: 12 };
  it.each([
    ["ArrowDown", -1, 0],
    ["ArrowDown", 99, 99],
    ["ArrowUp", -1, 0],
    ["ArrowUp", 5, 4],
    ["PageDown", 5, 15],
    ["PageUp", 5, 0],
    ["Home", 50, 0],
    ["End", 50, 99],
    ["a", 5, null],
    ["constructor", 5, null],
  ])("%s from row %i goes to %s", (key, at, to) => {
    expect(rowForKey(key, at, 100, view)).toBe(to);
  });

  it("scrolls no more than a row needs", () => {
    const box = { top: 10 * ROW_HEIGHT, height: 5 * ROW_HEIGHT };
    expect(scrollToRow(12, box)).toBe(box.top);
    expect(scrollToRow(9, box)).toBe(9 * ROW_HEIGHT);
    expect(scrollToRow(15, box)).toBe(11 * ROW_HEIGHT);
  });
});
