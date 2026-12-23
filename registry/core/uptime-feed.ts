import type { Incident, ResponsePoint, Service } from "./uptime";

/** A service with how long its answers took, over the last day. */
export type WatchedService = Service & {
  /** Oldest first, one for each `stepMs`. `responsePoints` makes them from checks. */
  readonly points: readonly ResponsePoint[];
};

export type UptimeSnapshot = {
  /** When this was up to date. */
  readonly now: number;
  readonly services: readonly WatchedService[];
  readonly incidents: readonly Incident[];
};

/** Where the uptime screen gets everything from. */
export type UptimeFeed = {
  /** What to draw before the first checks are here, and on a server. */
  readonly first: UptimeSnapshot;
  /** What there is now. The same object until something changes. */
  readonly get: () => UptimeSnapshot;
  /** Calls `listener` on every change, until the returned function runs. */
  readonly subscribe: (listener: () => void) => () => void;
  /** How long one point of a service is, in milliseconds. */
  readonly stepMs: number;
};
