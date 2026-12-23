import type { Tone } from "./tone";

/*
 * A slow field of dots beside a few words, and never behind them. The dots
 * appear in the order of an ordered dither. Inside an element with
 * `data-dither="off"` it is a soft light, and has no dots.
 */
const DOT = 4;
const EVERY_MS = 80;
/** Room around the words, in pixels. */
const ASIDE = 28;
const ABOVE = 6;
/** How far the light fades out before it reaches the words, in dots. */
const FADES = 26;

/** How dense it is at a place from 0 to 1, after so many seconds. */
const trouble = (x: number, y: number, s: number) =>
  Math.max(0, (x - 0.5) * 1.5) *
  (0.42 +
    0.3 * Math.sin(x * 9 + s * 0.9) +
    0.24 * Math.sin(y * 6 - s * 0.7 + x * 4)) *
  (0.5 + y * 0.6);
const calm = (x: number, y: number, s: number) =>
  Math.max(0, (x - 0.55) * 0.5) *
  (0.5 + 0.4 * Math.sin(x * 6 + s * 0.25) + 0.2 * Math.sin(y * 4 - s * 0.2)) *
  (0.4 + y * 0.7);
const DENSITY: Record<Tone, typeof calm> = {
  bad: trouble,
  waiting: (x, y, s) => 0.7 * trouble(x, y, s * 0.5),
  good: calm,
  running: calm,
  muted: calm,
};

type Box = readonly [left: number, top: number, right: number, bottom: number];

/** The lines of text in `words`, in dots from the corner of the canvas. */
function boxesOf(canvas: HTMLElement, words: Iterable<Element>): Box[] {
  const { left, top } = canvas.getBoundingClientRect();
  return [...words].flatMap((element) => {
    const range = document.createRange();
    range.selectNodeContents(element);
    return [...range.getClientRects()].map((line): Box => [
      (line.left - left - ASIDE) / DOT,
      (line.top - top - ABOVE) / DOT,
      (line.right - left + ASIDE) / DOT,
      (line.bottom - top + ABOVE) / DOT,
    ]);
  });
}
/** How far a dot is from the nearest words. Zero when it would be behind them. */
const distanceTo = (boxes: readonly Box[], x: number, y: number) =>
  boxes.reduce(
    (least, [left, top, right, bottom]) =>
      Math.min(
        least,
        Math.hypot(
          Math.max(left - x, 0, x - right),
          Math.max(top - y, 0, y - bottom),
        ),
      ),
    Infinity,
  );

/** What to draw: how dense each dot is, or how bright without dots. */
export function dotField(
  size: { columns: number; rows: number },
  options: {
    tone: Tone;
    seconds: number;
    boxes: readonly Box[];
    /** From which density on a dot is there. Null for a light without dots. */
    threshold: ((column: number, row: number) => number) | null;
  },
): Uint8ClampedArray<ArrayBuffer> {
  const { columns, rows } = size;
  const { tone, seconds, boxes, threshold } = options;
  const density = DENSITY[tone];
  const pixels = new Uint8ClampedArray(columns * rows * 4);
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const level = density(column / columns, row / rows, seconds);
      if (level <= 0) continue;
      const distance = distanceTo(boxes, column, row);
      if (distance === 0) continue;
      const near = Math.min(1, distance / FADES);
      pixels[(row * columns + column) * 4 + 3] = threshold
        ? level > threshold(column, row)
          ? 255
          : 0
        : 255 * Math.min(1, level) * near * near * (3 - 2 * near);
    }
  }
  return pixels;
}

/**
 * Draws in the text colour of the canvas until the returned function runs.
 * `words` finds what has to stay clear. A field that is `still` is drawn again
 * only when something around it changes.
 */
export function runDotField(
  canvas: HTMLCanvasElement,
  options: {
    words: () => Iterable<Element>;
    tone: () => Tone;
    still: () => boolean;
    threshold: (column: number, row: number) => number;
  },
): () => void {
  const calmDown = matchMedia("(prefers-reduced-motion: reduce)");
  const box = canvas.parentElement!;
  let drawn = "";
  const draw = (seconds: number) => {
    const context = canvas.getContext("2d");
    const size = {
      columns: Math.ceil(box.clientWidth / DOT),
      rows: Math.ceil(box.clientHeight / DOT),
    };
    if (!context || size.columns === 0 || size.rows === 0) return;
    const { color } = getComputedStyle(canvas);
    const smooth = canvas.closest("[data-dither=off]") !== null;
    const tone = options.tone();
    const boxes = boxesOf(canvas, options.words());
    const next = JSON.stringify([size, color, smooth, tone, boxes, seconds]);
    if (next === drawn) return;
    drawn = next;
    const { columns, rows } = size;
    if (canvas.width !== columns) canvas.width = columns;
    if (canvas.height !== rows) canvas.height = rows;
    canvas.style.width = `${columns * DOT}px`;
    canvas.style.height = `${rows * DOT}px`;
    canvas.style.imageRendering = smooth ? "auto" : "pixelated";
    const threshold = smooth ? null : options.threshold;
    const pixels = dotField(size, { tone, seconds, boxes, threshold });
    context.putImageData(new ImageData(pixels, columns, rows), 0, 0);
    // The colour of a theme can be written in any way, so the browser reads it.
    context.globalCompositeOperation = "source-in";
    context.fillStyle = color;
    context.fillRect(0, 0, columns, rows);
    context.globalCompositeOperation = "source-over";
  };

  let first: number | null = null;
  let last = -Infinity;
  let frame = 0;
  const show = (now: number) => {
    first ??= now;
    last = now;
    const still = options.still() || calmDown.matches;
    draw(still ? 0 : (now - first) / 1000);
  };
  const step = (now: number) => {
    if (now - last >= EVERY_MS) show(now);
    frame = requestAnimationFrame(step);
  };
  // The first picture, and one for each size, without a wait.
  const size = new ResizeObserver(() => show(performance.now()));
  size.observe(box);
  // Nobody looks at what is out of view.
  const inView = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    if (entry!.isIntersecting) frame = requestAnimationFrame(step);
  });
  inView.observe(canvas);
  return () => {
    size.disconnect();
    inView.disconnect();
    cancelAnimationFrame(frame);
  };
}
