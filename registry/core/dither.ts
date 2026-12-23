/*
 * The textures as CSS masks, the way dithercn (https://dithercn.dev, MIT)
 * draws them. Its own engine brings React along, so a project without React
 * gets these few fills instead. The same dots come out of both.
 */

/** For the `style` of an element that has a background colour. */
export type DitherMask = {
  maskImage: string;
  maskPosition?: string;
  maskRepeat: string;
  maskSize: string;
};

type Size = 4 | 8;

/** The order in which the dots of a tile fill up, as an ordered dither has it. */
export function threshold(size: Size, x: number, y: number): number {
  let rank = 0;
  for (let bit = 1; bit < size; bit *= 2) {
    const right = Math.floor(x / bit) % 2;
    const down = Math.floor(y / bit) % 2;
    rank = rank * 4 + 2 * ((right + down) % 2) + down;
  }
  return (rank + 0.5) / size ** 2;
}

/** A picture of the dots, with neighbours in a row drawn as one. */
function draw(
  width: number,
  height: number,
  filled: (x: number, y: number) => boolean,
): string {
  let path = "";
  for (let y = 0; y < height; y++) {
    let from = -1;
    for (let x = 0; x <= width; x++) {
      const on = x < width && filled(x, y);
      if (on && from < 0) from = x;
      if (on || from < 0) continue;
      path += `M${from} ${y}h${x - from}v1h${from - x}z`;
      from = -1;
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" shape-rendering="crispEdges"><path d="${path}"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

const dots = (count: number) => `calc(var(--dither-cell) * ${count})`;
const tile = (level: number, size: Size) =>
  draw(size, size, (x, y) => level > threshold(size, x, y));

/** One texture all over, with `level` of the dots filled, from 0 to 1. */
export const texture = (level: number, size: Size = 4): DitherMask => ({
  maskImage: tile(level, size),
  maskRepeat: "repeat",
  maskSize: dots(size),
});

/** Dense at the top, and thinner over `length` dots, however tall the element is. */
export function fade(from: number, to: number, length: number): DitherMask {
  const size = 8;
  const height = Math.ceil(length / size) * size;
  const ramp = draw(size, height, (x, y) => {
    const level = y >= length ? to : from + (to - from) * ((y + 0.5) / length);
    return level > threshold(size, x, y);
  });
  return {
    maskImage: `${ramp}, ${tile(to, size)}`,
    maskPosition: "left top, left top",
    maskRepeat: "repeat-x, repeat",
    maskSize: `${dots(size)} ${dots(height)}, ${dots(size)}`,
  };
}

/** Diagonal lines, for what nobody recorded. */
export const hatched: DitherMask = {
  maskImage: draw(4, 4, (x, y) => (x + y) % 4 === 3),
  maskRepeat: "repeat",
  maskSize: dots(4),
};
