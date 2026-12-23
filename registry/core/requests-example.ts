/*
 * What the requests screen shows until you give it your own: the traffic of a
 * small shop, whose payments answer too slowly for a while and then recover.
 * Put your own `requestFeed` here, under the same name.
 *
 * The traffic is state in, state out. Its clock and its chance are part of the
 * state, so a server and a browser draw the same page, and a test can replay it.
 */
import { formatLatency } from "./format";
import type { RequestFeed } from "./request-feed";
import { type ApiRequest, type RequestLogLine } from "./requests";
import { lastBuckets, type TimeWindow } from "./window";
import type { SpanKind, TraceSpan } from "./spans";

export const BUCKET_MS = 15_000;
export const BUCKETS = 48;
/** The first render, before anybody knows what time it is. Its last bucket is nearly full. */
export const FIRST = 1_766_447_999_000;

/** Payments break this long after `origin`, for this long, and again later. */
const BREAKS_FOR = 150_000;
const BREAKS_EVERY = 600_000;

export type Traffic = {
  now: number;
  /** When payments broke for the first time. */
  origin: number;
  nextAt: number;
  nextId: number;
  seed: number;
  /** Oldest first: what the chart shows, and what it would show live. */
  requests: ApiRequest[];
};

/** Each with its usual duration, and the share of all requests up to it. */
const ENDPOINTS = [
  ["GET", "/api/orders", "orders", "orders.list", 34, 0.3],
  ["GET", "/api/orders/:id", "orders", "orders.get", 18, 0.55],
  ["GET", "/api/products", "catalog", "catalog.search", 71, 0.7],
  ["PATCH", "/api/cart", "cart", "cart.update", 44, 0.85],
  ["POST", "/api/orders", "orders", "orders.place", 236, 0.93],
  ["POST", "/api/sessions", "auth", "auth.signIn", 112, 1],
] as const;
const PLACE_ORDER = ENDPOINTS[4];
/** In the order the filters list them. */
export const KNOWN = {
  service: ["orders", "catalog", "cart", "auth"],
  method: ["GET", "POST", "PATCH"],
};

const ERRORS = {
  payment: {
    name: "PaymentTimeout",
    message: "payments took too long to answer",
    stack: [
      "PaymentTimeout: payments took too long to answer",
      "    at charge (src/orders/payments.ts:41:11)",
      "    at async takePayment (src/orders/place.ts:78:19)",
      "    at async orders.place (src/orders/place.ts:22:5)",
    ].join("\n"),
  },
  database: {
    name: "ConnectionLost",
    message: "connection to the database was lost",
    stack: [
      "ConnectionLost: connection to the database was lost",
      "    at Pool.query (src/db/pool.ts:112:13)",
      "    at async handle (src/server.ts:64:20)",
    ].join("\n"),
  },
};
/** What a client did wrong, by service. */
const REFUSALS: Record<string, string> = {
  orders: "No such order",
  catalog: "No such product",
  cart: "quantity must be at least 1",
  auth: "email is not an address",
};

/** The request that comes next. `chance` gives a number from 0 up to 1. */
function make(
  id: number,
  startedAt: number,
  broken: boolean,
  chance: () => number,
): ApiRequest {
  const which = chance();
  const [method, route, service, handler, usual] =
    broken && chance() < 0.45
      ? PLACE_ORDER
      : ENDPOINTS.find((each) => which < each[5])!;
  const payment = broken && handler === "orders.place";
  const luck = chance();
  const status = payment
    ? 500
    : luck < 0.05
      ? method === "GET"
        ? 404
        : 400
      : luck < 0.06
        ? 500
        : method === "POST"
          ? 201
          : 200;
  const error = payment
    ? ERRORS.payment
    : status === 500
      ? ERRORS.database
      : status >= 400
        ? { message: REFUSALS[service]! }
        : undefined;
  return {
    id: `req_${id}`,
    startedAt,
    durationMs: Math.round(
      usual * (0.6 + chance() * 0.9) * (payment ? 4.6 : 1),
    ),
    method,
    route,
    service,
    handler,
    status,
    traceId:
      (Math.imul(id + 1, 2654435761) >>> 0).toString(16).padStart(8, "0") +
      "baff6555",
    ...(error ? { error } : {}),
  };
}

const rangeOf = (now: number): TimeWindow =>
  lastBuckets(now, BUCKET_MS, BUCKETS);

/**
 * The same traffic, some time later. Nothing changes until something happens.
 * `held` is the time a chart holds on to while a window is chosen.
 */
export function advance(
  traffic: Traffic,
  now: number,
  held?: TimeWindow,
): Traffic {
  const { from } = rangeOf(now);
  const moved = from !== rangeOf(traffic.now).from;
  if (now < traffic.nextAt && !moved) return traffic;
  let { nextId, seed } = traffic;
  const chance = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const requests = traffic.requests.filter(
    ({ startedAt: at }) =>
      at >= from || (held && at >= held.from && at < held.to),
  );
  // After a long pause, only what the chart can still show.
  let at = Math.max(traffic.nextAt, from);
  for (; at <= now; at += 1100 + chance() * 1900) {
    const since = at - traffic.origin;
    const broken = since >= 0 && since % BREAKS_EVERY < BREAKS_FOR;
    requests.push(make(nextId++, Math.round(at), broken, chance));
  }
  return { ...traffic, now, nextAt: at, nextId, seed, requests };
}

const before = FIRST - BUCKETS * BUCKET_MS;
/** Twelve full minutes, the same for everybody. */
export const firstTraffic: Traffic = advance(
  {
    now: before,
    origin: FIRST - 244_000,
    nextAt: before,
    nextId: 0,
    seed: 9,
    requests: [],
  },
  FIRST,
);

/** Moves the traffic to the visitor's own time, without a change to the picture. */
export function moveTo(traffic: Traffic, now: number): Traffic {
  const by = Math.floor((now - traffic.now) / BUCKET_MS) * BUCKET_MS;
  return {
    ...traffic,
    now: traffic.now + by,
    origin: traffic.origin + by,
    nextAt: traffic.nextAt + by,
    requests: traffic.requests.map((each) => ({
      ...each,
      startedAt: each.startedAt + by,
    })),
  };
}

type Step = readonly [
  name: string,
  kind: SpanKind,
  /** Where it starts and how long it takes, as shares of the request. */
  at: number,
  takes: number,
  /** The step that started it, by its place in the list. */
  parent: number,
  attributes: TraceSpan["attributes"],
  failed?: boolean,
];

const sql = (text: string, rows: number) => ({
  "db.system": "postgresql",
  "db.statement": text,
  "db.rows": rows,
});

/** What ran inside a request. */
export function spansOf(request: ApiRequest): TraceSpan[] {
  const { handler = "", service = "", method, route, status } = request;
  const failed = (status ?? 0) >= 500;
  const unpaid = request.error?.name === ERRORS.payment.name;
  const steps: Step[] = [
    [
      `${method} ${route}`,
      "http",
      0,
      1,
      -1,
      { "http.method": method, "http.route": route, "http.status": status },
      failed,
    ],
  ];
  if (status !== 400) {
    steps.push([handler, "action", 0.02, 0.96, 0, { service }, failed]);
    if (handler === "orders.place") {
      steps.push(
        [
          "select stock",
          "db",
          0.04,
          0.08,
          1,
          sql("select sku, left from stock where sku = any($1) for update", 2),
        ],
        ["take payment", "action", 0.14, unpaid ? 0.8 : 0.52, 1, {}, unpaid],
        [
          "POST payments.example/charges",
          "fetch",
          0.16,
          unpaid ? 0.77 : 0.42,
          3,
          {
            "http.url": "https://payments.example/charges",
            "http.status": unpaid ? null : 201,
            "http.timeout": unpaid ? formatLatency(request.durationMs!) : "2s",
          },
          unpaid,
        ],
      );
      if (!unpaid) {
        steps.push(
          [
            "insert payment",
            "db",
            0.6,
            0.05,
            3,
            sql("insert into payments (order_id, charge) values ($1, $2)", 1),
          ],
          [
            "insert order",
            "db",
            0.69,
            0.09,
            1,
            sql(
              "insert into orders (id, customer, total) values ($1, $2, $3)",
              1,
            ),
          ],
          ["send receipt", "job", 0.8, 0.17, 1, { queue: "email", attempt: 1 }],
        );
      }
    } else if (service === "auth") {
      steps.push(
        [
          "select user",
          "db",
          0.05,
          0.12,
          1,
          sql("select id, hash from users where email = $1", 1),
        ],
        ["check password", "action", 0.2, 0.66, 1, { algorithm: "argon2id" }],
        [
          "insert session",
          "db",
          0.88,
          0.08,
          1,
          sql("insert into sessions (id, user_id) values ($1, $2)", 1),
        ],
      );
    } else if (service === "catalog") {
      steps.push(
        [
          "search products",
          "db",
          0.06,
          0.6,
          1,
          sql("select id, name from products where name ilike $1 limit 24", 24),
        ],
        [
          "select prices",
          "db",
          0.68,
          0.22,
          1,
          sql(
            "select product_id, cents from prices where product_id = any($1)",
            24,
          ),
        ],
      );
    } else {
      steps.push([
        `${method === "GET" ? "select" : "update"} ${service}`,
        "db",
        0.12,
        0.7,
        1,
        method === "GET"
          ? sql(
              `select * from ${service} where customer = $1`,
              status === 404 ? 0 : 3,
            )
          : sql(`update ${service} set items = $2 where customer = $1`, 1),
      ]);
    }
    if (failed && !unpaid) {
      // The database is gone, so its first query is the last thing that ran.
      const at = steps.findIndex(([, kind]) => kind === "db");
      const [name, kind, from, , parent, attributes] = steps[at]!;
      const broken = { ...attributes, "db.rows": 0 };
      steps.length = at;
      steps.push([name, kind, from, 0.96 - from, parent, broken, true]);
    }
  }
  const took = request.durationMs ?? 0;
  return steps.map(
    ([name, kind, at, takes, parent, attributes = {}, broke], index) => ({
      id: `${request.id}.${index}`,
      parentId: parent < 0 ? null : `${request.id}.${parent}`,
      name,
      kind,
      startedAt: request.startedAt + at * took,
      durationMs: takes * took,
      attributes,
      ...(broke && request.error ? { error: request.error } : {}),
    }),
  );
}

/** What a request logged. */
export function logsOf(request: ApiRequest): RequestLogLine[] {
  const { id, startedAt, handler, status, error } = request;
  const took = request.durationMs ?? 0;
  const order = 58_200 + (Number(id.slice(4)) % 90);
  return [
    {
      id: `${id}.start`,
      at: startedAt + 1,
      level: "info",
      message:
        handler === "orders.place"
          ? `placing order ${order}`
          : `handling ${handler}`,
    },
    {
      id: `${id}.end`,
      at: startedAt + took * 0.97,
      level: (status ?? 0) >= 500 ? "error" : error ? "warn" : "info",
      message: error?.message ?? "done",
    },
  ];
}

// The feed

/** Requests stay this long, so a window that is held keeps what it shows. */
const KEPT_MS = 3_600_000;
const EVERY_MS = 500;

let current: Traffic = firstTraffic;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<() => void>();
const move = () => {
  const now = Date.now();
  const from = current === firstTraffic ? moveTo(firstTraffic, now) : current;
  current = advance(from, now, { from: now - KEPT_MS, to: now });
  for (const each of listeners) each();
};

export const requestFeed: RequestFeed = {
  first: firstTraffic,
  known: KNOWN,
  get: () => current,
  subscribe(listener) {
    listeners.add(listener);
    timer ??= setInterval(move, EVERY_MS);
    move();
    return () => {
      listeners.delete(listener);
      if (listeners.size > 0) return;
      clearInterval(timer);
      timer = undefined;
    };
  },
  open: async (request) => ({
    spans: spansOf(request),
    logs: logsOf(request),
  }),
};
