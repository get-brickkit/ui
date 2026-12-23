import { expect, it } from "vitest";
import { threshold } from "~registry/core/dither";
import { dotField } from "~registry/core/dot-field";

const size = { columns: 100, rows: 40 };
const bayer = (column: number, row: number) => threshold(8, column, row);
const draw = (
  boxes: Array<readonly [number, number, number, number]>,
  dithered: boolean,
  tone: "bad" | "good" = "bad",
) => {
  const pixels = dotField(size, {
    tone,
    seconds: 3,
    boxes,
    threshold: dithered ? bayer : null,
  });
  return (column: number, row: number) =>
    pixels[(row * size.columns + column) * 4 + 3]!;
};
const all = (of: ReturnType<typeof draw>) =>
  Array.from({ length: size.columns * size.rows }, (_, index) =>
    of(index % size.columns, Math.floor(index / size.columns)),
  );

it("is never behind the words, with dots and without", () => {
  const words = [60, 10, 90, 30] as const;
  expect(all(draw([], true)).some((alpha) => alpha > 0)).toBe(true);
  for (const dithered of [true, false]) {
    const at = draw([words], dithered);
    for (let column = 60; column <= 90; column++) {
      for (let row = 10; row <= 30; row++) expect(at(column, row)).toBe(0);
    }
    expect(all(at).some((alpha) => alpha > 0)).toBe(true);
  }
});

it("is dots or a light, and more of it when something is wrong", () => {
  const dots = all(draw([], true));
  expect(new Set(dots)).toEqual(new Set([0, 255]));
  expect(new Set(all(draw([], false))).size).toBeGreaterThan(20);
  const calm = all(draw([], true, "good"));
  const count = (list: number[]) => list.filter(Boolean).length;
  expect(count(dots)).toBeGreaterThan(count(calm));
});
