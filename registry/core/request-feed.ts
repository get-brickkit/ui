import type { ApiRequest, RequestLogLine } from "./requests";
import type { TraceSpan } from "./spans";

export type RequestSnapshot = {
  /** When the requests were last up to date. */
  readonly now: number;
  /** Every request you have, in any order. */
  readonly requests: readonly ApiRequest[];
};

/** Where the requests screen gets everything from. */
export type RequestFeed = {
  /** What to draw before the first requests are here, and on a server. */
  readonly first: RequestSnapshot;
  /** What there is now. The same object until something changes. */
  readonly get: () => RequestSnapshot;
  /** Calls `listener` on every change, until the returned function runs. */
  readonly subscribe: (listener: () => void) => () => void;
  /** Loads the spans and the log lines of one request. */
  readonly open: (
    request: ApiRequest,
  ) => Promise<{ spans: TraceSpan[]; logs: RequestLogLine[] }>;
  /** The values that the filters list first, in your order. */
  readonly known?: Partial<
    Record<"outcome" | "service" | "method", readonly string[]>
  >;
};
