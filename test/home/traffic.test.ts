import { expect, it } from "vitest";
import {
  chartRange,
  filterRequests,
  NO_FILTERS,
} from "~registry/core/requests";
import {
  advance,
  BUCKET_MS,
  BUCKETS,
  FIRST,
  firstTraffic,
} from "@/home/traffic";

it("keeps what a held chart shows, and what it goes back to", () => {
  const held = chartRange(FIRST, BUCKET_MS, BUCKETS);
  const shown = (traffic: typeof firstTraffic, window = held) =>
    filterRequests(traffic.requests, { ...NO_FILTERS, window });
  let traffic = firstTraffic;
  let now = FIRST;
  while (now < FIRST + 3_600_000) {
    now += 5000;
    traffic = advance(traffic, now, held);
  }
  // Nothing after the last request it had, up to the end of the held range.
  expect(shown(traffic).slice(0, firstTraffic.requests.length)).toEqual(
    firstTraffic.requests,
  );
  const live = chartRange(now, BUCKET_MS, BUCKETS);
  expect(shown(traffic, live).length).toBeGreaterThan(200);
  expect(traffic.requests).toHaveLength(
    shown(traffic).length + shown(traffic, live).length,
  );
  expect(
    advance(traffic, now + BUCKET_MS).requests[0]!.startedAt,
  ).toBeGreaterThan(held.to);
});
