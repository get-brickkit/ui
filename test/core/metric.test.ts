import { expect, it } from "vitest";
import { formatMetric } from "~registry/core/metric";
import { historyPieces } from "~registry/core/series";

it("draws a hole as a hole", () => {
  expect(historyPieces([0, 10, null, 5, null]).map(({ line }) => line)).toEqual(
    // The value alone gets a line of one step.
    ["M0 32L25 2", "M62.5 17L87.5 17"],
  );
});

it("lies flat when there was only zero, and is empty without a history", () => {
  expect(historyPieces([0, 0])[0]!.line).toBe("M0 32L100 32");
  expect(historyPieces([null, null])).toEqual([]);
  expect(historyPieces([])).toEqual([]);
});

it("reads each unit its own way", () => {
  expect(formatMetric(12_400, "count")).toBe("12,400");
  expect(formatMetric(0.004, "rate")).toBe("0.4%");
  expect(formatMetric(1100, "duration")).toBe("1.10s");
});
