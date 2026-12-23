import { Schema } from "effect";
import type * as Requests from "../core/requests";
import type * as Spans from "../core/spans";

/*
 * The data of the request items as Schemas, for the props of your own
 * components and to read what your server sends. The types are those of
 * `core/requests.ts` and `core/spans.ts`.
 */

export const RequestError: Schema.Codec<Requests.RequestError> = Schema.Struct({
  message: Schema.String,
  name: Schema.optionalKey(Schema.String),
  stack: Schema.optionalKey(Schema.String),
});

export const ApiRequest: Schema.Codec<Requests.ApiRequest> = Schema.Struct({
  id: Schema.String,
  startedAt: Schema.Number,
  durationMs: Schema.NullOr(Schema.Number),
  method: Schema.String,
  route: Schema.String,
  status: Schema.NullOr(Schema.Number),
  service: Schema.optionalKey(Schema.String),
  handler: Schema.optionalKey(Schema.String),
  traceId: Schema.optionalKey(Schema.String),
  error: Schema.optionalKey(RequestError),
});

export const RequestLogLine: Schema.Codec<Requests.RequestLogLine> =
  Schema.Struct({
    id: Schema.String,
    at: Schema.Number,
    level: Schema.Literals(["debug", "info", "warn", "error"]),
    message: Schema.String,
  });

export const RequestSort: Schema.Codec<Requests.RequestSort> = Schema.Literals([
  "newest",
  "slowest",
]);

const TimeWindow = Schema.Struct({ from: Schema.Number, to: Schema.Number });
export const ChosenWindow: Schema.Codec<Requests.ChosenWindow> = Schema.Struct({
  ...TimeWindow.fields,
  within: Schema.optionalKey(TimeWindow),
});

export const TrafficBucket: Schema.Codec<Requests.TrafficBucket> =
  Schema.Struct({
    at: Schema.Number,
    ok: Schema.Number,
    client: Schema.Number,
    server: Schema.Number,
    running: Schema.Number,
    missing: Schema.Boolean,
  });

export const RequestFilters: Schema.Codec<Requests.RequestFilters> =
  Schema.Struct({
    search: Schema.String,
    outcome: Schema.Array(Schema.String),
    service: Schema.Array(Schema.String),
    method: Schema.Array(Schema.String),
    window: Schema.NullOr(ChosenWindow),
  });

export const FilterGroup: Schema.Codec<Requests.FilterGroup> = Schema.Struct({
  id: Schema.Literals(["outcome", "service", "method"]),
  title: Schema.String,
  options: Schema.Array(
    Schema.Struct({
      value: Schema.String,
      label: Schema.String,
      count: Schema.Number,
    }),
  ),
});

export const TraceSpan: Schema.Codec<Spans.TraceSpan> = Schema.Struct({
  id: Schema.String,
  parentId: Schema.NullOr(Schema.String),
  name: Schema.String,
  kind: Schema.Literals(["http", "action", "db", "fetch", "job"]),
  startedAt: Schema.Number,
  durationMs: Schema.NullOr(Schema.Number),
  error: Schema.optionalKey(RequestError),
  attributes: Schema.optionalKey(Schema.Record(Schema.String, Schema.Json)),
});
