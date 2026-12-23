import type { LogLine } from "./logs";

export type LogSnapshot = {
  /** When the lines were last up to date. */
  readonly now: number;
  /** Every line you have, in any order. */
  readonly lines: readonly LogLine[];
};

/** Where the logs screen gets everything from. */
export type LogFeed = {
  /** What to draw before the first lines are here, and on a server. */
  readonly first: LogSnapshot;
  /** What there is now. The same object until something changes. */
  readonly get: () => LogSnapshot;
  /** Calls `listener` on every change, until the returned function runs. */
  readonly subscribe: (listener: () => void) => () => void;
  /** The services to choose from, in your order. */
  readonly services: readonly string[];
};
