import { expect, it } from "vitest";
import {
  keepPlace,
  measured,
  placeRows,
  readStream,
  STREAM_AT_REST,
  streamRows,
  type HeldLines,
} from "~registry/core/log-stream";
import { ROWS_AT_ONCE } from "~registry/core/log-stream-styles";
import type { LogLine } from "~registry/core/logs";

const line = (id: string, at: number): LogLine => ({
  id,
  at,
  level: "info",
  message: id,
});
const of = (list: LogLine[], resetKey: unknown = null): HeldLines => ({
  list,
  all: list,
  resetKey,
});
const [a, b, c] = [line("a", 1), line("b", 2), line("c", 3)];
const before = of([b, a]);
const later = of([c, b, a]);

it("holds still while a line is open, and counts what is new", () => {
  const reading = readStream(STREAM_AT_REST, before, "a");
  expect(reading.held).toBe(before);
  expect(readStream(reading, later, "a")).toBe(reading);
  const { rows, fresh, open } = streamRows(later.list, before.list, "a", 40);
  expect([rows.length, fresh, open]).toEqual([2, 1, 1]);
  expect(readStream(reading, later, null).held).toBeNull();
});

it("starts with a few rows, and says how many lines are left", () => {
  const lines = Array.from({ length: 100 }, (_, at) => ({
    ...line(String(at), -at),
    // The last fifty are one row.
    ...(at < 50 ? {} : { level: "error" as const, message: "it broke" }),
  }));
  expect(streamRows(lines, null, null, 40)).toMatchObject({ left: 60 });
  expect(streamRows(lines, null, null, 80)).toMatchObject({ left: 0 });
  const { rows, open } = streamRows(lines, null, "45", 40);
  expect([rows.length, open]).toEqual([46, 45]);
});

it("starts again with a few rows for another search", () => {
  const more = { ...readStream(STREAM_AT_REST, before, null), limit: 320 };
  expect(readStream(more, later, null).limit).toBe(320);
  expect(readStream(more, of([a], {}), null).limit).toBe(ROWS_AT_ONCE);
});

it("knows which lines are new to somebody", () => {
  const first = readStream(STREAM_AT_REST, before, null);
  expect(first.seen).toBe(2);
  // Live, what comes is new.
  expect(readStream(first, later, null).seen).toBe(2);
  // A list that is held has been seen, and so has the result of a search.
  expect(readStream(first, later, "a").seen).toBe(3);
  expect(readStream(first, of(later.list as LogLine[], {}), null).seen).toBe(3);
});

it("keeps the row that is open and the one with the focus in the page", () => {
  const view = { first: 500, count: 20 };
  const { start, drawn, tabStop } = placeRows({ view }, 1000, 3, 900);
  expect([start, tabStop, drawn.length]).toEqual([492, 900, 38]);
  // In the order of the list, so nothing that has the focus is moved.
  expect(drawn[0]).toEqual({ index: 3, apart: true });
  expect(drawn[1]).toEqual({ index: 492, apart: false });
  expect(drawn.at(-1)).toEqual({ index: 900, apart: true });
  const inView = placeRows({ view }, 1000, 510, 510);
  expect(inView.drawn.some(({ apart }) => apart)).toBe(false);
  expect(placeRows({ view }, 1000, -1, -1).tabStop).toBe(500);
  expect(placeRows({ view }, 2, -1, -1).drawn).toHaveLength(2);
});

it("keeps what was pressed in its place when a row above it closes", () => {
  const reading = { ...STREAM_AT_REST, openHeight: 300 };
  expect(keepPlace(9, reading, 4)).toBe(-300);
  expect(keepPlace(2, reading, 4)).toBe(0);
  expect(keepPlace(9, reading, -1)).toBe(0);
});

it("is the same object while the same rows are in view", () => {
  const box = { top: 0, height: 360, row: 36, openHeight: 0 };
  const once = measured(STREAM_AT_REST, box, -1);
  expect(once.view).toEqual({ first: 0, count: 11 });
  expect(measured(once, { ...box, top: 35 }, -1)).toBe(once);
  // On a phone the rows are taller.
  expect(measured(once, { ...box, row: 62 }, -1).view.count).toBe(7);
});

it("comes to rest when a line is open and another search finds nothing", () => {
  const nothing = of([], "another search");
  const reading = readStream(STREAM_AT_REST, before, "a");
  const once = readStream(reading, nothing, "a");
  expect(readStream(once, nothing, "a")).toBe(once);
  expect(readStream(once, before, "a").held).toBe(before);
});

it("goes on when a filter leaves out the line that is open", () => {
  const reading = readStream(STREAM_AT_REST, before, "a");
  const without = readStream(reading, of([b], "filter"), "a");
  expect(without.held).toBeNull();
  expect(readStream(without, before, "a").held).toBe(before);
});
