import { formatCount, formatLatency } from "./format";
import type { Tone } from "./tone";

/** What went wrong, for a request or a span. */
export type RequestError = {
  message: string;
  /** The class or the code: `PaymentTimeout`. */
  name?: string;
  stack?: string;
};

/** One request an API has answered, or is still answering. */
export type ApiRequest = {
  id: string;
  /** Epoch milliseconds. */
  startedAt: number;
  /** Null while it runs. */
  durationMs: number | null;
  method: string;
  /** The pattern and not the address: `/api/orders/:id`. */
  route: string;
  /** Null while it runs, and when it ended without an answer. */
  status: number | null;
  service?: string;
  /** The code that answered: `orders.place`. */
  handler?: string;
  traceId?: string;
  error?: RequestError;
};

export type LogLevel = "debug" | "info" | "warn" | "error";
export type RequestLogLine = {
  id: string;
  /** Epoch milliseconds. */
  at: number;
  level: LogLevel;
  message: string;
};

/** From a moment up to, and without, another one. Epoch milliseconds. */
export type TimeWindow = { from: number; to: number };

/** A window somebody chose in a chart. */
export type ChosenWindow = TimeWindow & {
  /** What the chart showed then. `chartRange` keeps it there until the window is cleared. */
  within?: TimeWindow;
};

/**
 * One request for each id, as it was the last time. A stream that connects
 * again sends some of them twice. Everything here that takes requests does this
 * by itself, so you only need it for a total of your own.
 */
export function uniqueRequests(
  requests: readonly ApiRequest[],
): readonly ApiRequest[] {
  const byId = new Map(requests.map((each) => [each.id, each]));
  return byId.size === requests.length ? requests : [...byId.values()];
}

// Outcome

export type Outcome = "ok" | "client" | "server" | "running";

export const OUTCOME_LABEL: Record<Outcome, string> = {
  ok: "Succeeded",
  client: "Client error",
  server: "Server error",
  running: "Running",
};

export const OUTCOME_TONE: Record<Outcome, Tone> = {
  ok: "good",
  client: "waiting",
  server: "bad",
  running: "muted",
};

/** A request that has not finished has not failed. */
export function outcomeOf(request: ApiRequest): Outcome {
  if (request.durationMs === null) return "running";
  const { status } = request;
  if (status !== null && status >= 400 && status < 500) return "client";
  return status === null || status >= 500 || request.error ? "server" : "ok";
}

/** What a list shows as the status: `500`, or a word when there is no number. */
export function statusText(request: ApiRequest): string {
  if (request.durationMs === null) return "Running";
  return request.status === null ? "No answer" : String(request.status);
}

// Filters

/** What a request can be filtered by, in the order the panel shows. */
export const FACETS = ["outcome", "service", "method"] as const;
export type Facet = (typeof FACETS)[number];

const FACET_TITLE: Record<Facet, string> = {
  outcome: "Outcome",
  service: "Service",
  method: "Method",
};

/** Values in one list are alternatives. The lists all have to match. */
export type RequestFilters = {
  search: string;
  outcome: readonly string[];
  service: readonly string[];
  method: readonly string[];
  window: ChosenWindow | null;
};

export const NO_FILTERS: RequestFilters = {
  search: "",
  outcome: [],
  service: [],
  method: [],
  window: null,
};

/** True when the search or a list is set. The window has its own way out. */
export const hasFilters = (filters: RequestFilters): boolean =>
  filters.search.trim() !== "" ||
  FACETS.some((facet) => filters[facet].length > 0);

export const clearFilters = (filters: RequestFilters): RequestFilters => ({
  ...NO_FILTERS,
  window: filters.window,
});

export function toggleFilter(
  filters: RequestFilters,
  facet: Facet,
  value: string,
): RequestFilters {
  const chosen = filters[facet];
  return {
    ...filters,
    [facet]: chosen.includes(value)
      ? chosen.filter((each) => each !== value)
      : [...chosen, value],
  };
}

const valueOf = (request: ApiRequest, facet: Facet): string | undefined =>
  facet === "outcome" ? outcomeOf(request) : request[facet];

const inWindow = (request: ApiRequest, window: TimeWindow | null) =>
  window === null ||
  (request.startedAt >= window.from && request.startedAt < window.to);

const found = (request: ApiRequest, needle: string) =>
  needle === "" ||
  [
    `${request.method} ${request.route}`,
    request.handler,
    request.service,
    request.error?.message,
    request.traceId,
    statusText(request),
  ].some((text) => text?.toLowerCase().includes(needle));

const chosen = (request: ApiRequest, filters: RequestFilters, facet: Facet) => {
  if (filters[facet].length === 0) return true;
  const value = valueOf(request, facet);
  return value !== undefined && filters[facet].includes(value);
};

/** The requests that match. A chart leaves out the window it chooses. */
export function filterRequests(
  requests: readonly ApiRequest[],
  filters: RequestFilters,
  without?: "window",
): ApiRequest[] {
  const needle = filters.search.trim().toLowerCase();
  const window = without === "window" ? null : filters.window;
  return uniqueRequests(requests).filter(
    (request) =>
      inWindow(request, window) &&
      FACETS.every((facet) => chosen(request, filters, facet)) &&
      found(request, needle),
  );
}

export type FilterOption = { value: string; label: string; count: number };
export type FilterGroup = {
  id: Facet;
  title: string;
  options: readonly FilterOption[];
};

/** All of them, so the panel does not jump when one more request runs. */
const OUTCOMES = Object.keys(OUTCOME_LABEL);

/**
 * The options of a filter panel with their counts. A count ignores its own
 * group, so it says what you would get by choosing that option too.
 *
 * An option is there for every value in `requests`, matching or not. `known`
 * keeps values in the list, in your order, when no request has them.
 */
export function filterGroups(
  requests: readonly ApiRequest[],
  filters: RequestFilters,
  known: Partial<Record<Facet, readonly string[]>> = {},
): FilterGroup[] {
  const needle = filters.search.trim().toLowerCase();
  const counts = FACETS.map(() => new Map<string, number>());
  for (const request of uniqueRequests(requests)) {
    const matches = FACETS.map((facet) => chosen(request, filters, facet));
    const rest = inWindow(request, filters.window) && found(request, needle);
    for (const [index, facet] of FACETS.entries()) {
      const value = valueOf(request, facet);
      if (value === undefined) continue;
      const counted =
        rest && matches.every((match, other) => match || other === index);
      const count = counts[index]!;
      count.set(value, (count.get(value) ?? 0) + (counted ? 1 : 0));
    }
  }
  return FACETS.map((facet, index) => {
    const count = counts[index]!;
    const first = known[facet] ?? (facet === "outcome" ? OUTCOMES : []);
    // A chosen value stays, or nobody could take the choice back.
    const others = [...new Set([...count.keys(), ...filters[facet]])]
      .filter((value) => !first.includes(value))
      .sort();
    return {
      id: facet,
      title: FACET_TITLE[facet],
      options: [...first, ...others].map((value) => ({
        value,
        label:
          facet === "outcome"
            ? (OUTCOME_LABEL[value as Outcome] ?? value)
            : value,
        count: count.get(value) ?? 0,
      })),
    };
  });
}

/** Options of a group before "Show more". */
const OPTIONS_AT_ONCE = 8;
/** The options to show: the first ones, and whatever is chosen. */
export const shownOptions = (
  options: readonly FilterOption[],
  chosen: readonly string[],
  all: boolean,
): readonly FilterOption[] =>
  all
    ? options
    : options.filter(
        (each, index) => index < OPTIONS_AT_ONCE || chosen.includes(each.value),
      );

// Order

export type RequestSort = "newest" | "slowest";
export const SORTS: ReadonlyArray<readonly [RequestSort, string]> = [
  ["newest", "Newest"],
  ["slowest", "Slowest"],
];

const newest = (a: ApiRequest, b: ApiRequest) =>
  b.startedAt - a.startedAt || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0);

/** Requests that still run have no duration, so they are last in `slowest`. */
export function sortRequests(
  requests: readonly ApiRequest[],
  sort: RequestSort,
): ApiRequest[] {
  return uniqueRequests(requests).toSorted(
    sort === "newest"
      ? newest
      : (a, b) => (b.durationMs ?? -1) - (a.durationMs ?? -1) || newest(a, b),
  );
}

// Buckets

export type TrafficBucket = {
  /** When it starts. Epoch milliseconds. */
  at: number;
  ok: number;
  client: number;
  server: number;
  running: number;
  /** Part of this time was not recorded, so the counts are too low. */
  missing: boolean;
};

/** The last `count` buckets, on whole multiples of `bucketMs`, with `now` in the last. */
export function lastBuckets(
  now: number,
  bucketMs: number,
  count: number,
): TimeWindow {
  const to = (Math.floor(now / bucketMs) + 1) * bucketMs;
  return { from: to - bucketMs * count, to };
}

/**
 * What a chart of `count` buckets shows. It moves on with `now`, and holds
 * still while a window is chosen, so the window cannot slide out of it.
 */
export function chartRange(
  now: number,
  bucketMs: number,
  count: number,
  window: ChosenWindow | null = null,
): TimeWindow {
  const live = lastBuckets(now, bucketMs, count);
  if (window === null) return live;
  if (window.within) return window.within;
  // It came from somewhere else, like an address, so the chart ends with it.
  const to = Math.min(live.to, Math.ceil(window.to / bucketMs) * bucketMs);
  return { from: to - bucketMs * count, to };
}

/**
 * A window from somewhere else, like an address, made as wide as the buckets it
 * touches. The chart counts whole buckets and the filters exact times, so both
 * count the same requests in it.
 */
export const wholeWindow = (
  { from, to }: TimeWindow,
  bucketMs: number,
): ChosenWindow => ({
  from: Math.floor(from / bucketMs) * bucketMs,
  to: Math.ceil(to / bucketMs) * bucketMs,
});

/** Counts requests by time. `gaps` are the times that nobody recorded. */
export function bucketRequests(
  requests: readonly ApiRequest[],
  range: TimeWindow,
  bucketMs: number,
  gaps: readonly TimeWindow[] = [],
): TrafficBucket[] {
  const count = Math.max(1, Math.ceil((range.to - range.from) / bucketMs));
  const buckets = Array.from({ length: count }, (_, index): TrafficBucket => {
    const at = range.from + index * bucketMs;
    return {
      at,
      ok: 0,
      client: 0,
      server: 0,
      running: 0,
      missing: gaps.some((gap) => gap.from < at + bucketMs && gap.to > at),
    };
  });
  for (const request of uniqueRequests(requests)) {
    if (!inWindow(request, range)) continue;
    const index = Math.floor((request.startedAt - range.from) / bucketMs);
    buckets[index]![outcomeOf(request)]++;
  }
  return buckets;
}

export const bucketTotal = (bucket: TrafficBucket): number =>
  bucket.ok + bucket.client + bucket.server + bucket.running;

/** A bucket in words: `5 succeeded, 1 client, 2 server`. */
export function bucketText(bucket: TrafficBucket): string {
  if (bucket.missing && bucketTotal(bucket) === 0) return "No data";
  return [
    `${formatCount(bucket.ok)} succeeded`,
    `${formatCount(bucket.client)} client`,
    `${formatCount(bucket.server)} server`,
    bucket.running > 0 ? `${formatCount(bucket.running)} running` : null,
    bucket.missing ? "some missing" : null,
  ]
    .filter(Boolean)
    .join(", ");
}

/** The top of the scale: a round number, so the bars do not move on every request. */
export function scaleTop(buckets: readonly TrafficBucket[]): number {
  const most = buckets.reduce(
    (max, each) => Math.max(max, bucketTotal(each)),
    0,
  );
  if (most <= 8) return 8;
  const size = 10 ** Math.floor(Math.log10(most));
  return [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]
    .map((step) => step * size)
    .find((step) => step >= most)!;
}

/** The buckets of a window as indexes, the second one not included. */
export function windowIndexes(
  buckets: readonly TrafficBucket[],
  bucketMs: number,
  window: TimeWindow | null,
): [start: number, end: number] {
  const from = buckets[0]?.at ?? 0;
  if (window === null) return [0, buckets.length];
  const index = (at: number, round: (value: number) => number) =>
    Math.min(buckets.length, Math.max(0, round((at - from) / bucketMs)));
  return [index(window.from, Math.floor), index(window.to, Math.ceil)];
}

/** The window over these buckets, or null when it is all of them or none. */
export function windowOf(
  buckets: readonly TrafficBucket[],
  bucketMs: number,
  start: number,
  end: number,
): ChosenWindow | null {
  if (end <= start || (start <= 0 && end >= buckets.length)) return null;
  const from = buckets[0]!.at;
  return {
    from: from + start * bucketMs,
    to: from + end * bucketMs,
    within: { from, to: from + buckets.length * bucketMs },
  };
}

/** `12 minutes`, for a length of time that is a round number of something. */
export function spanText(ms: number): string {
  for (const [size, unit] of [
    [86_400_000, "day"],
    [3_600_000, "hour"],
    [60_000, "minute"],
    [1000, "second"],
  ] as const) {
    if (ms >= size) {
      const count = Math.round((ms / size) * 10) / 10;
      return `${formatCount(count)} ${unit}${count === 1 ? "" : "s"}`;
    }
  }
  return formatLatency(ms);
}

// Totals. All of them are null when no request has finished.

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

/** Server errors as a share of the finished requests. */
export function errorRate(requests: readonly ApiRequest[]): number | null {
  let finished = 0;
  let failed = 0;
  for (const request of uniqueRequests(requests)) {
    const outcome = outcomeOf(request);
    if (outcome !== "running") finished++;
    if (outcome === "server") failed++;
  }
  return finished === 0 ? null : failed / finished;
}

const durationAt =
  (fraction: number) =>
  (requests: readonly ApiRequest[]): number | null =>
    percentile(
      uniqueRequests(requests)
        .flatMap(({ durationMs }) => (durationMs === null ? [] : [durationMs]))
        .sort((a, b) => a - b),
      fraction,
    );
export const medianDuration = durationAt(0.5);
/** What the slowest 5% take at least. */
export const slowDuration = durationAt(0.95);

/** One total over time, in `points` steps. A step without requests is null. */
export function historyOf(
  requests: readonly ApiRequest[],
  range: TimeWindow,
  points: number,
  total: (requests: readonly ApiRequest[]) => number | null,
): Array<number | null> {
  const size = (range.to - range.from) / points;
  const steps = Array.from({ length: points }, (): ApiRequest[] => []);
  for (const request of uniqueRequests(requests)) {
    if (!inWindow(request, range)) continue;
    const index = Math.floor((request.startedAt - range.from) / size);
    steps[Math.min(points - 1, index)]!.push(request);
  }
  return steps.map(total);
}

/** Everything about one request as text, to paste into a ticket or a chat. */
export function requestReport(
  request: ApiRequest,
  logs: readonly RequestLogLine[] = [],
): string {
  const { error } = request;
  return [
    `${request.method} ${request.route}`,
    `Status: ${statusText(request)}`,
    `Started: ${new Date(request.startedAt).toISOString()}`,
    request.durationMs === null
      ? "Took: still running"
      : `Took: ${formatLatency(request.durationMs)}`,
    request.handler && `Handled by: ${request.handler}`,
    request.traceId && `Trace: ${request.traceId}`,
    error &&
      `\n${error.name ? `${error.name}: ` : ""}${error.message}${error.stack ? `\n${error.stack}` : ""}`,
    logs.length > 0 && "\nLogs",
    ...logs.map(
      (line) =>
        `+${formatLatency(line.at - request.startedAt)} ${line.level} ${line.message}`,
    ),
  ]
    .filter((line) => typeof line === "string" && line !== "")
    .join("\n");
}
