import { describe, expect, it } from "vitest";
import {
  bucketRequests,
  bucketText,
  bucketTotal,
  clearFilters,
  errorRate,
  filterGroups,
  filterRequests,
  hasFilters,
  historyOf,
  medianDuration,
  NO_FILTERS,
  outcomeOf,
  scaleTop,
  sortRequests,
  toggleFilter,
  uniqueRequests,
  type ApiRequest,
  type TrafficBucket,
} from "~registry/core/requests";
import { percentile } from "~registry/core/series";
import {
  chartRange,
  lastBuckets,
  spanText,
  wholeWindow,
  windowIndexes,
  windowOf,
} from "~registry/core/window";

const request = (id: string, over: Partial<ApiRequest> = {}): ApiRequest => ({
  id,
  startedAt: 1000,
  durationMs: 20,
  method: "GET",
  route: "/api/orders",
  status: 200,
  service: "orders",
  ...over,
});
const LIST = [
  request("a"),
  request("b", { method: "POST", status: 500, startedAt: 2000 }),
  request("c", { service: "cart", status: 404, startedAt: 3000 }),
  request("d", { service: "cart", status: null, durationMs: null }),
];
const ids = (list: readonly ApiRequest[]) => list.map(({ id }) => id).join("");
const counts = (group: ReturnType<typeof filterGroups>[number]) =>
  Object.fromEntries(group.options.map(({ value, count }) => [value, count]));

describe("outcomes", () => {
  it.each([
    [{ status: 201 }, "ok"],
    [{ status: 404 }, "client"],
    [{ status: 503 }, "server"],
    // It ended, and nobody got an answer.
    [{ status: null }, "server"],
    [{ status: 200, error: { message: "stream broke" } }, "server"],
    // Unfinished is not failed.
    [{ status: null, durationMs: null }, "running"],
  ] as const)("%o is %s", (over, outcome) => {
    expect(outcomeOf(request("x", over))).toBe(outcome);
  });
});

describe("a request that came twice", () => {
  const was = request("d", { status: null, durationMs: null });
  const twice = [was, ...LIST.slice(0, 3), request("d", { status: 500 })];

  it("counts once, as it was the last time", () => {
    const running = { ...NO_FILTERS, outcome: ["running"] };
    expect(uniqueRequests(LIST)).toBe(LIST);
    expect(filterRequests(twice, NO_FILTERS)).toHaveLength(4);
    expect(filterRequests(twice, running)).toEqual([]);
    expect(sortRequests(twice, "newest")).toHaveLength(4);
    expect(counts(filterGroups(twice, NO_FILTERS)[0]!)).toEqual({
      ok: 1,
      client: 1,
      server: 2,
      running: 0,
    });
    const range = { from: 0, to: 5000 };
    const [bucket] = bucketRequests(twice, range, 5000);
    expect(bucket).toMatchObject({ ok: 1, client: 1, server: 2, running: 0 });
    expect(errorRate(twice)).toBe(0.5);
    expect(historyOf(twice, range, 1, (list) => list.length)).toEqual([4]);
  });
});

describe("filters", () => {
  it("joins values of one list with or, and the lists with and", () => {
    const filters = {
      ...NO_FILTERS,
      outcome: ["ok", "server"],
      service: ["orders"],
    };
    expect(ids(filterRequests(LIST, filters))).toBe("ab");
    expect(ids(filterRequests(LIST, { ...filters, method: ["GET"] }))).toBe(
      "a",
    );
  });

  it("searches the method with the route, the service and the status", () => {
    const search = (text: string) =>
      ids(filterRequests(LIST, { ...NO_FILTERS, search: text }));
    expect(search(" post /API ")).toBe("b");
    expect(search("cart")).toBe("cd");
    expect(search("500")).toBe("b");
    expect(search(".*")).toBe("");
  });

  it("starts a window with its first moment and ends it before the last", () => {
    const filters = { ...NO_FILTERS, window: { from: 1000, to: 3000 } };
    expect(ids(filterRequests(LIST, filters))).toBe("abd");
    expect(ids(filterRequests(LIST, filters, "window"))).toBe("abcd");
  });

  it("counts each group without its own choice", () => {
    const [outcome, service, method] = filterGroups(LIST, {
      ...NO_FILTERS,
      outcome: ["server"],
    });
    expect(counts(outcome!)).toEqual({
      ok: 1,
      client: 1,
      server: 1,
      running: 1,
    });
    expect(counts(service!)).toEqual({ cart: 0, orders: 1 });
    expect(counts(method!)).toEqual({ GET: 0, POST: 1 });
  });

  it("agrees with the list on what a choice gives", () => {
    const filters = { ...NO_FILTERS, service: ["cart"], search: "api" };
    for (const group of filterGroups(LIST, filters)) {
      for (const { value, count } of group.options) {
        const only = { ...filters, [group.id]: [value] };
        expect(filterRequests(LIST, only)).toHaveLength(count);
      }
    }
  });

  it("keeps known and chosen options that no request has", () => {
    const [, service] = filterGroups(
      LIST,
      { ...NO_FILTERS, service: ["gone"] },
      { service: ["orders", "auth"] },
    );
    expect(service!.options.map(({ value }) => value)).toEqual([
      "orders",
      "auth",
      "cart",
      "gone",
    ]);
  });

  it("always lists every outcome, so the panel does not jump", () => {
    const [outcome] = filterGroups([LIST[0]!], NO_FILTERS);
    expect(outcome!.options.map(({ label }) => label)).toEqual([
      "Succeeded",
      "Client error",
      "Server error",
      "Running",
    ]);
  });

  it("clears everything but the window", () => {
    const window = { from: 0, to: 1 };
    const filters = toggleFilter({ ...NO_FILTERS, window }, "method", "GET");
    expect(hasFilters(filters)).toBe(true);
    expect(clearFilters(filters)).toEqual({ ...NO_FILTERS, window });
    expect(toggleFilter(filters, "method", "GET").method).toEqual([]);
  });
});

describe("order", () => {
  it("puts the newest or the slowest first, and what still runs last", () => {
    const list = [
      ...LIST,
      request("e", { durationMs: 900 }),
      request("f", { durationMs: 20 }),
    ];
    expect(ids(sortRequests(list, "newest"))).toBe("cbfeda");
    expect(ids(sortRequests(list, "slowest"))).toBe("ecbfad");
  });
});

describe("buckets", () => {
  it("puts now in the last bucket", () => {
    expect(lastBuckets(1500, 1000, 3)).toEqual({ from: -1000, to: 2000 });
    expect(lastBuckets(2000, 1000, 3)).toEqual({ from: 0, to: 3000 });
  });

  it("counts by outcome and knows a gap from a quiet time", () => {
    const buckets = bucketRequests(LIST, { from: 0, to: 5000 }, 1000, [
      { from: 3500, to: 4200 },
    ]);
    expect(buckets.map(bucketText)).toEqual([
      "0 succeeded, 0 client, 0 server",
      "1 succeeded, 0 client, 0 server, 1 running",
      "0 succeeded, 0 client, 1 server",
      "0 succeeded, 1 client, 0 server, some missing",
      "No data",
    ]);
  });

  it("keeps a scale until the bars pass it", () => {
    const top = (ok: number) =>
      scaleTop([{ ok, client: 0, server: 0, running: 0 } as TrafficBucket]);
    expect([0, 8, 9, 11, 13, 41, 100, 101, 9999].map(top)).toEqual([
      8, 8, 10, 12, 15, 50, 100, 120, 10_000,
    ]);
  });

  it("holds a range still while a window is chosen, however long", () => {
    const live = chartRange(4500, 1000, 5);
    expect(live).toEqual({ from: 0, to: 5000 });
    const window = windowOf(bucketRequests([], live, 1000), 1000, 0, 2);
    for (let now = 4500; now < 4500 + 3_600_000; now += 7919) {
      expect(chartRange(now, 1000, 5, window)).toEqual(live);
    }
    expect(chartRange(3_600_000, 1000, 5)).toEqual({
      from: 3_596_000,
      to: 3_601_000,
    });
  });

  it("ends with a window that came from somewhere else, and not after now", () => {
    const range = (from: number, to: number) =>
      chartRange(100_500, 1000, 5, { from, to });
    expect(range(20_000, 22_400)).toEqual({ from: 18_000, to: 23_000 });
    expect(range(99_000, 200_000)).toEqual({ from: 96_000, to: 101_000 });
  });

  it("counts the same as the filters in a window from an address", () => {
    const window = wholeWindow({ from: 1500, to: 2100 }, 1000);
    expect(window).toEqual({ from: 1000, to: 3000 });
    const range = chartRange(3500, 1000, 4, window);
    const buckets = bucketRequests(LIST, range, 1000);
    const [start, end] = windowIndexes(buckets, 1000, window);
    const inside = buckets.slice(start, end).map(bucketTotal);
    expect(inside.reduce((sum, each) => sum + each)).toBe(
      filterRequests(LIST, { ...NO_FILTERS, window }).length,
    );
    expect(wholeWindow(window, 1000)).toEqual(window);
  });

  it("turns a window into indexes and back", () => {
    const buckets = bucketRequests([], { from: 0, to: 5000 }, 1000);
    const window = { from: 1000, to: 3000 };
    expect(windowIndexes(buckets, 1000, window)).toEqual([1, 3]);
    expect(windowOf(buckets, 1000, 1, 3)).toEqual({
      ...window,
      within: { from: 0, to: 5000 },
    });
    expect(windowIndexes(buckets, 1000, null)).toEqual([0, 5]);
    expect(windowOf(buckets, 1000, 0, 5)).toBeNull();
    // It has moved out of the chart.
    expect(windowIndexes(buckets, 1000, { from: -9e3, to: -8e3 })).toEqual([
      0, 0,
    ]);
  });
});

it.each([
  [1000, "1 second"],
  [30_000, "30 seconds"],
  [90_000, "1.5 minutes"],
  [7_200_000, "2 hours"],
  [250, "250ms"],
])("%d ms is %s", (ms, text) => {
  expect(spanText(ms)).toBe(text);
});

describe("totals", () => {
  it("counts finished requests only, and says nothing about none", () => {
    expect(errorRate(LIST)).toBeCloseTo(1 / 3);
    expect(errorRate([LIST[3]!])).toBeNull();
    expect(medianDuration([LIST[3]!])).toBeNull();
  });

  it("reads a percentile between two values", () => {
    expect(percentile([10, 20], 0.5)).toBe(15);
    expect(percentile([1, 2, 3, 4, 5], 0.95)).toBeCloseTo(4.8);
    expect(percentile([7], 0.95)).toBe(7);
  });

  it("leaves a hole in the history where there was nothing", () => {
    expect(historyOf(LIST, { from: 0, to: 4000 }, 4, errorRate)).toEqual([
      null,
      0,
      1,
      0,
    ]);
  });
});
