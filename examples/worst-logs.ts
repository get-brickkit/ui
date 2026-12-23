import {
  bucketLines,
  type LogLevel,
  type LogLine,
} from "../registry/core/logs";

const T = 1_766_400_000_000;
const LONG = "a-very-long-name-without-any-place-to-break-it-".repeat(8);
const EVIL =
  '<img src=x onerror="alert(1)">\u202e\u200b \u001b[31mred\u001b[0m \u001b]8;;https://evil.example\u0007here\u001b]8;;\u0007\u0000';
const LEVELS: LogLevel[] = ["info", "info", "error", "error", "warn", "debug"];

const many = (count: number): LogLine[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `line ${count - index}`,
    at: T - index * 90,
    level: LEVELS[index % LEVELS.length]!,
    service: ["orders", "payments", "worker"][Math.floor(index / 6) % 3]!,
    message: index % 6 === 2 || index % 6 === 3 ? "it broke" : `said ${index}`,
    fields: { order: `ord_${index}`, ms: index % 900 },
  }));

const awkward: LogLine[] = [
  EVIL,
  LONG,
  "",
  "Line one\n  at two\n  at three",
  "إعادة نشر خدمة الدفع إلى الإصدار السابق",
  "0123456789abcdef".repeat(65_536),
].map((message, index) => ({
  id: `${index} ${message.slice(0, 50)}`,
  at: T - index * 86_400_000,
  level: LEVELS[index]!,
  service: index % 2 ? LONG : EVIL,
  message,
  fields: {
    [LONG]: LONG,
    [EVIL]: EVIL,
    ["__proto__"]: "kept",
    "": "",
    deep: { list: [1, null, { a: LONG }] },
    big: "0123456789abcdef".repeat(65_536),
  },
}));

/** Lines that no design has in mind: long, hostile and very many. */
export const WORST_LOGS: Record<string, Record<string, unknown>> = {
  "log-volume": {
    "300 buckets": {
      buckets: bucketLines(many(10_000), { from: T - 900_000, to: T }, 3000, [
        { from: T - 900_000, to: T - 800_000 },
      ]),
      bucketMs: 3000,
      firstHidden: [],
      firstWindow: { from: T - 300_000, to: T - 90_000 },
    },
    "millions of lines": {
      buckets: Array.from({ length: 60 }, (_, index) => ({
        at: T + index * 15_000,
        error: index === 9 ? 1 : 0,
        warn: 1,
        info: 12_345_678 + index,
        debug: 987_654_321,
        missing: false,
      })),
      bucketMs: 15_000,
    },
  },
  "log-stream": {
    "10000 lines": { lines: many(10_000) },
    "awkward text": {
      lines: awkward,
      firstOpen: awkward[0]!.id,
      search: '<img "here" a-very',
      error: LONG,
    },
    "one megabyte": { lines: awkward, firstOpen: awkward[5]!.id },
  },
};
