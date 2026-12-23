import { expect, it } from "vitest";
import {
  advanceLog,
  FIRST_LINES_AT,
  firstLog,
  moveLogTo,
} from "~registry/core/logs-example";
import { bucketLines } from "~registry/core/logs";
import { lastBuckets } from "~registry/core/window";

const counts = (log: typeof firstLog) =>
  bucketLines(log.lines, lastBuckets(log.now, 15_000, 60), 15_000).map(
    ({ error, warn, info }) => [error, warn, info].join(),
  );

it("starts with an outage in the middle of a quiet day", () => {
  const errors = bucketLines(
    firstLog.lines,
    lastBuckets(FIRST_LINES_AT, 15_000, 60),
    15_000,
  ).map(({ error }) => error);
  expect(errors.slice(0, 30).every((each) => each === 0)).toBe(true);
  expect(Math.max(...errors)).toBeGreaterThan(20);
  expect(errors.slice(-8).every((each) => each === 0)).toBe(true);
});

it("looks the same at the visitor's own time", () => {
  const now = 1_798_000_123_456;
  expect(counts(moveLogTo(firstLog, now, 15_000))).toEqual(counts(firstLog));
});

it("goes on by itself, keeps an hour, and has no line twice or from later", () => {
  let log = firstLog;
  for (let minute = 1; minute <= 90; minute++) {
    log = advanceLog(log, FIRST_LINES_AT + minute * 60_000);
  }
  const at = log.lines.map((each) => each.at);
  expect(new Set(log.lines.map(({ id }) => id)).size).toBe(log.lines.length);
  expect(Math.max(...at)).toBeLessThanOrEqual(log.now);
  expect(Math.min(...at)).toBeGreaterThanOrEqual(log.now - 3_600_000);
  expect(advanceLog(log, log.nextAt - 1)).toBe(log);
});
