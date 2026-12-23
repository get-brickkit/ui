/* Numbers over time: a line with the space under it, and what they say. */

/** The size that a history is drawn in. The picture stretches to its box. */
export const PLOT = { width: 100, height: 34 };
const HIGHEST = 2;
const LOWEST = 32;

/** A stretch of the history without a hole in it. */
export type HistoryPiece = {
  /** The line, as an SVG path. */
  line: string;
  /** The space under it, as a CSS shape. */
  area: string;
};

/** Draws a history from zero up. A null is a hole, and not a zero. */
export function historyPieces(
  values: ReadonlyArray<number | null>,
): HistoryPiece[] {
  const top = values.reduce<number>((max, each) => Math.max(max, each ?? 0), 0);
  const step = values.length > 1 ? PLOT.width / (values.length - 1) : 0;
  const yOf = (value: number) =>
    top === 0 ? LOWEST : LOWEST - (value / top) * (LOWEST - HIGHEST);
  const runs: Array<Array<[x: number, y: number]>> = [];
  let run: Array<[x: number, y: number]> | null = null;
  for (const [index, value] of values.entries()) {
    if (value === null) {
      run = null;
      continue;
    }
    if (!run) runs.push((run = []));
    run.push([index * step, yOf(value)]);
  }
  const round = (value: number) => Math.round(value * 100) / 100;
  return runs.map((points) => {
    // One value alone has no line, so it gets a short one.
    if (points.length === 1) {
      const [x, y] = points[0]!;
      const half = (step || PLOT.width) / 2;
      points = [
        [Math.max(0, x - half), y],
        [Math.min(PLOT.width, x + half), y],
      ];
    }
    const corners = [
      [points[0]![0], PLOT.height] as const,
      ...points,
      [points.at(-1)![0], PLOT.height] as const,
    ];
    return {
      line: points
        .map(([x, y], index) => `${index ? "L" : "M"}${round(x)} ${round(y)}`)
        .join(""),
      area: `polygon(${corners
        .map(
          ([x, y]) =>
            `${round((x / PLOT.width) * 100)}% ${round((y / PLOT.height) * 100)}%`,
        )
        .join(", ")})`,
    };
  });
}

/** The value below which `fraction` of the list lies. The list is ascending. */
export function percentile(
  ascending: readonly number[],
  fraction: number,
): number | null {
  if (ascending.length === 0) return null;
  const position = (ascending.length - 1) * fraction;
  const low = ascending[Math.floor(position)]!;
  const high = ascending[Math.ceil(position)]!;
  return low + (high - low) * (position - Math.floor(position));
}

/** The top of a scale: a round number, so the bars do not move on every one more. */
export function roundTop(most: number): number {
  if (most <= 8) return 8;
  const size = 10 ** Math.floor(Math.log10(most));
  return [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
    .map((step) => step * size)
    .find((step) => step >= most)!;
}
