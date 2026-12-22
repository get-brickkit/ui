/**
 * One timer for every countdown and live bar on the page, so they all move
 * together. It runs only while something listens.
 */
const EVERY_MS = 500;
const listeners = new Set<() => void>();
let now = 0;
let timer: ReturnType<typeof setInterval> | undefined;

export const clock = {
  getSnapshot(): number {
    if (listeners.size === 0 && Math.abs(Date.now() - now) >= EVERY_MS) {
      now = Date.now();
    }
    return now;
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    timer ??= setInterval(() => {
      now = Date.now();
      for (const each of listeners) each();
    }, EVERY_MS);
    return () => {
      listeners.delete(listener);
      if (listeners.size === 0) {
        clearInterval(timer);
        timer = undefined;
      }
    };
  },
};
