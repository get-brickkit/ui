import type { TraceSpan } from "../registry/core/spans";
import type {
  ApiRequest,
  RequestLogLine,
  TrafficBucket,
} from "../registry/core/requests";

/** When the examples happen. */
export const AT = 1_766_447_990_000;
export const MINUTE = 60_000;

const timeout = {
  name: "PaymentTimeout",
  message: "payments took too long to answer",
  stack:
    "PaymentTimeout: payments took too long to answer\n    at charge (src/orders/payments.ts:41:11)\n    at async orders.place (src/orders/place.ts:22:5)",
};

export const failed: ApiRequest = {
  id: "req_6",
  startedAt: AT - 9_000,
  durationMs: 1102,
  method: "POST",
  route: "/api/orders",
  status: 500,
  service: "orders",
  handler: "orders.place",
  traceId: "a5718ecebaff6555",
  error: timeout,
};
export const running: ApiRequest = {
  id: "req_8",
  startedAt: AT - 4_000,
  durationMs: null,
  method: "POST",
  route: "/api/exports",
  status: null,
  service: "reports",
  handler: "reports.export",
};
export const REQUESTS: ApiRequest[] = [
  running,
  {
    id: "req_7",
    startedAt: AT - 6_000,
    durationMs: 18,
    method: "GET",
    route: "/api/orders/:id",
    status: 200,
    service: "orders",
    handler: "orders.get",
  },
  failed,
  {
    id: "req_5",
    startedAt: AT - 12_000,
    durationMs: 55,
    method: "PATCH",
    route: "/api/cart",
    status: 400,
    service: "cart",
    handler: "cart.update",
    error: { message: "quantity must be at least 1" },
  },
  {
    id: "req_4",
    startedAt: AT - 15_000,
    durationMs: 71,
    method: "GET",
    route: "/api/products",
    status: 200,
    service: "catalog",
    handler: "catalog.search",
  },
  {
    id: "req_3",
    startedAt: AT - 21_000,
    durationMs: 5000,
    method: "GET",
    route: "/api/orders",
    status: null,
    service: "orders",
    handler: "orders.list",
    error: { message: "The client went away" },
  },
];

export const LOGS: RequestLogLine[] = [
  {
    id: "1",
    at: AT - 8_999,
    level: "info",
    message: "placing order 58232",
  },
  {
    id: "2",
    at: AT - 8_400,
    level: "warn",
    message: "payments is slow, waiting up to 1s",
  },
  {
    id: "3",
    at: AT - 7_930,
    level: "error",
    message: "payments took too long to answer",
  },
];

/** Requests by the minute, as `ok client server`. */
const COUNTS =
  "42 1 0,45 0 0,39 2 0,47 0 1,44 1 0,48 0 0,41 0 0,46 3 0,43 0 0,22 1 19,14 0 31,17 2 27,29 0 12,44 0 1,47 1 0,45 0 0,49 0 0,46 1 0";
export const BUCKETS: TrafficBucket[] = COUNTS.split(",").map((text, index) => {
  const [ok, client, server] = text.split(" ").map(Number);
  return {
    at: AT - (18 - index) * MINUTE,
    ok: ok!,
    client: client!,
    server: server!,
    running: 0,
    missing: false,
  };
});

const S = AT - 9_000;
export const SPANS: TraceSpan[] = [
  {
    id: "a",
    parentId: null,
    name: "POST /api/orders",
    kind: "http",
    startedAt: S,
    durationMs: 1102,
    error: timeout,
    attributes: { "http.route": "/api/orders", "http.status": 500 },
  },
  {
    id: "b",
    parentId: "a",
    name: "orders.place",
    kind: "action",
    startedAt: S + 22,
    durationMs: 1058,
    error: timeout,
  },
  {
    id: "c",
    parentId: "b",
    name: "select stock",
    kind: "db",
    startedAt: S + 44,
    durationMs: 88,
    attributes: {
      "db.system": "postgresql",
      "db.statement": "select sku, left from stock where sku = any($1)",
      "db.rows": 2,
    },
  },
  {
    id: "d",
    parentId: "b",
    name: "POST payments.example/charges",
    kind: "fetch",
    startedAt: S + 176,
    durationMs: 848,
    error: timeout,
    attributes: {
      "http.url": "https://payments.example/charges",
      "http.timeout": "848ms",
    },
  },
];
