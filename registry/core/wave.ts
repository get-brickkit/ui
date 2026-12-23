/*
 * A wave of dots that crosses its box again and again, for a wait without a
 * known end. The dots appear in the order of an ordered dither. Inside an
 * element with `data-dither="off"` it is a soft light, and has no dots.
 */
const DOT = 3;
const EVERY_MS = 70;
const CROSSES_MS = 900;

/** How dense the dots are at a place from 0 to 1, with the wave at `at`. */
const density = (x: number, at: number) =>
  0.1 + 0.75 * Math.exp(-(((x - at) * 7) ** 2));

/**
 * Draws in the text colour of the canvas until the returned function runs.
 * `threshold` says from which density on a dot is there, by its column and row.
 */
export function runWave(
  canvas: HTMLCanvasElement,
  threshold: (column: number, row: number) => number,
): () => void {
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const box = canvas.parentElement!;
  const draw = (at: number) => {
    const columns = Math.ceil(box.clientWidth / DOT);
    const rows = Math.ceil(box.clientHeight / DOT);
    canvas.width = columns;
    canvas.height = rows;
    canvas.style.width = `${columns * DOT}px`;
    canvas.style.height = `${rows * DOT}px`;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.fillStyle = getComputedStyle(canvas).color;
    const solid = canvas.closest("[data-dither=off]") !== null;
    for (let column = 0; column < columns; column++) {
      const level = density(column / columns, at);
      if (solid) {
        context.globalAlpha = level;
        context.fillRect(column, 0, 1, rows);
        continue;
      }
      for (let row = 0; row < rows; row++) {
        if (level > threshold(column, row)) context.fillRect(column, row, 1, 1);
      }
    }
  };
  if (still) {
    const observer = new ResizeObserver(() => draw(0.75));
    observer.observe(box);
    return () => observer.disconnect();
  }
  let first: number | null = null;
  let last = -Infinity;
  const step = (now: number) => {
    first ??= now;
    if (now - last >= EVERY_MS) {
      last = now;
      draw((((now - first) / CROSSES_MS) % 1.4) - 0.2);
    }
    frame = requestAnimationFrame(step);
  };
  let frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
}
