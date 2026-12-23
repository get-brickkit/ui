import type { LogBucket, LogLine } from "../registry/core/logs";
import { AT, MINUTE } from "./requests";

const line = (
  id: number,
  secondsAgo: number,
  level: LogLine["level"],
  service: string,
  message: string,
  fields: NonNullable<LogLine["fields"]>,
): LogLine => ({
  id: `line_${id}`,
  at: AT - secondsAgo * 1000,
  level,
  service,
  message,
  fields,
});

/** What the shop said while its payments failed, the newest first. */
export const LINES: LogLine[] = [
  line(16, 1.109, "info", "orders", "order placed", {
    order: "ord_58241",
    total: "36.00 EUR",
    ms: 226,
    trace: "3c6ef372baff6555",
  }),
  line(15, 2.272, "info", "auth", "signed in", {
    user: "usr_205",
    ms: 129,
    trace: "daa66d2bbaff6555",
  }),
  line(14, 3.855, "info", "orders", "order placed", {
    order: "ord_58240",
    total: "36.00 EUR",
    ms: 252,
    trace: "78dde6e4baff6555",
  }),
  line(13, 5.44, "warn", "catalog", "stock is low", {
    sku: "PLT-024",
    left: 4,
    trace: "1715609dbaff6555",
  }),
  line(12, 8.898, "error", "orders", "payments took too long to answer", {
    order: "ord_58232",
    status: 500,
    ms: 1102,
    error: "PaymentTimeout",
    trace: "a5718ecebaff6555",
  }),
  ...[8.95, 9.4, 9.8].map((ago, index) =>
    line(
      11 - index,
      ago,
      "error",
      "orders",
      "payments took too long to answer",
      {
        order: `ord_5823${1 - (index % 2)}`,
        status: 500,
        ms: 1100,
        error: "PaymentTimeout",
        trace: `f13c07${index}2baff6555`,
      },
    ),
  ),
  line(8, 10.4, "warn", "payments", "no answer from stripe, trying again", {
    order: "ord_58232",
    attempt: 2,
    ms: 1000,
    trace: "a5718ecebaff6555",
  }),
  line(7, 11.2, "warn", "payments", "no answer from stripe, trying again", {
    order: "ord_58231",
    attempt: 2,
    ms: 1000,
    trace: "f13c0702baff6555",
  }),
  line(6, 12.1, "info", "catalog", "search answered", {
    q: "bowl",
    hits: 12,
    ms: 41,
    trace: "5384540fbaff6555",
  }),
  line(5, 13.6, "debug", "catalog", "cache hit", {
    key: "products:bowl",
    trace: "5384540fbaff6555",
  }),
  line(4, 15.2, "info", "worker", "receipt sent", {
    order: "ord_58229",
    to: "a***@example.com",
    ms: 210,
    trace: "8ff34781baff6555",
  }),
];

/** Lines by the minute, as `error warn info debug`. */
const COUNTS =
  "0 1 34 11,0 0 38 12,1 2 31 9,0 0 40 14,0 1 36 12,0 0 39 10,0 1 33 13,0 0 41 12,2 1 35 11,24 13 12 6,38 19 9 4,31 22 11 5,12 6 28 9,0 1 37 12,0 0 40 13,1 0 36 11,0 2 39 12,0 0 38 10";
export const LOG_BUCKETS: LogBucket[] = COUNTS.split(",").map((text, index) => {
  const [error, warn, info, debug] = text.split(" ").map(Number);
  return {
    at: AT - (18 - index) * MINUTE,
    error: error!,
    warn: warn!,
    info: info!,
    debug: debug!,
    missing: false,
  };
});
