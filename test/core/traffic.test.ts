import { describe, expect, it } from "vitest";
import { bucketText, type TrafficBucket } from "~registry/core/requests";
import { legendOf, readTraffic } from "~registry/core/traffic";
import {
  bucketAt,
  edgeText,
  isOther,
  moveDrag,
  moveEdge,
  placeIn,
  startDrag,
  tapped,
} from "~registry/core/window";

const MINUTE = 60_000;
const buckets = Array.from({ length: 10 }, (_, index): TrafficBucket => ({
  at: index * MINUTE,
  ok: 1,
  client: 0,
  server: 0,
  running: 0,
  missing: index === 9,
}));
const read = (from?: number, to?: number) =>
  readTraffic(
    buckets,
    MINUTE,
    from === undefined ? null : { from: from * MINUTE, to: to! * MINUTE },
  );

describe("readTraffic", () => {
  it("counts the window and says what it covers", () => {
    expect(read()).toMatchObject({
      total: "10",
      caption: "in 10 minutes, with 1 minute not fully recorded",
    });
    expect(read(2, 5)).toMatchObject({ total: "3", caption: "in this window" });
    expect(read(2.5, 4.5)).toMatchObject({
      total: "3",
      caption: "in the whole bars of this window",
    });
    expect(read(-5, 3)).toMatchObject({
      total: "3",
      caption: "in the part of this window that is on the chart",
    });
    expect(read(20, 30)).toMatchObject({
      total: "–",
      outside: true,
      caption: "this window is not on the chart",
    });
  });

  it("explains running requests only when there are some", () => {
    expect(legendOf(buckets)).not.toContain("running");
    expect(legendOf([{ ...buckets[0]!, running: 1 }])).toContain("running");
  });

  it("names the time of an edge and the bucket beside it", () => {
    const time = (at: number) => `${at / MINUTE}m`;
    const text = (edge: "start" | "end", from: number, to: number) =>
      edgeText(edge, buckets, MINUTE, read(from, to), time, bucketText);
    expect(text("start", 2, 5)).toMatch(/^2m, next to it 1 succeeded/);
    expect(text("end", 2, 5)).toMatch(/^5m, next to it 1 succeeded/);
    expect(text("start", 20, 30)).toBe("Outside of the chart");
  });
});

describe("dragging", () => {
  it("keeps a pointer that left the bars on them", () => {
    const box = { left: 100, width: 200 };
    expect(placeIn(box, 150, 10)).toBe(2.5);
    expect(placeIn(box, 0, 10)).toBe(0);
    expect(bucketAt(placeIn(box, 999, 10), 10)).toBe(9);
  });

  it("is a drag only after the pointer has moved, and then also back", () => {
    const start = startDrag(3.2, null, read(), null);
    expect(moveDrag(start, 3.7)).toEqual({ drag: start, chosen: null });
    const { drag, chosen } = moveDrag(start, 6.1);
    expect(chosen).toEqual([3, 7]);
    expect(moveDrag(drag, 1.5).chosen).toEqual([1, 4]);
    expect(moveDrag(drag, 3.3).chosen).toEqual([3, 4]);
  });

  it("moves an edge past the other one, and is never empty", () => {
    const held = startDrag(2, "start", read(2, 5), null);
    expect(moveDrag(held, 3.8).chosen).toEqual([4, 5]);
    expect(moveDrag(held, 5.2).chosen).toBeNull();
    expect(moveDrag(held, 7.9).chosen).toEqual([5, 8]);
  });

  it("has something to take back once an edge has moved", () => {
    const before = { from: 2 * MINUTE, to: 5 * MINUTE };
    const held = startDrag(2, "start", read(2, 5), before);
    expect(moveDrag(held, 3).drag).toMatchObject({ moved: true, before });
    expect(tapped(moveDrag(held, 3).drag, 3, null)).toBeNull();
  });

  it("reads out a bucket on a tap, and puts it away on the next", () => {
    const press = startDrag(3, null, read(), null);
    expect(tapped(press, 3, null)).toBe(3);
    expect(tapped(press, 3, 3)).toBeNull();
    expect(tapped({ ...press, moved: true }, 3, null)).toBeNull();
  });
});

describe("the edges with the keyboard", () => {
  it.each([
    ["start", "ArrowRight", 2, 5, [3, 5], 3],
    ["start", "End", 2, 5, [4, 5], 4],
    ["start", "Home", 2, 5, [0, 5], 0],
    ["end", "ArrowLeft", 2, 5, [2, 4], 3],
    ["end", "Home", 2, 5, [2, 3], 2],
    ["end", "End", 2, 5, [2, 10], 9],
  ] as const)("%s, %s", (edge, key, from, to, chosen, active) => {
    expect(moveEdge(key, edge, read(from, to))).toEqual({ chosen, active });
  });

  it("leaves other keys alone", () => {
    expect(moveEdge("Tab", "start", read())).toBeNull();
  });
});

it("reports a window once", () => {
  const window = { from: 1, to: 2 };
  expect(isOther({ ...window, within: window }, window)).toBe(false);
  expect(isOther(null, null)).toBe(false);
  expect(isOther(null, window)).toBe(true);
});
