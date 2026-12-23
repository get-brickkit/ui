import { Schema } from "effect";
import type * as Uptime from "../core/uptime";

/*
 * The data of the uptime items as Schemas, for the props of your own components
 * and to read what your server sends. The types are those of `core/uptime.ts`.
 */

export const UptimeDay: Schema.Codec<Uptime.UptimeDay> = Schema.Struct({
  at: Schema.Number,
  checkedMs: Schema.Number,
  downMs: Schema.Number,
});

export const Service: Schema.Codec<Uptime.Service> = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  address: Schema.optionalKey(Schema.String),
  state: Schema.Literals(["up", "slow", "down"]),
  since: Schema.Number,
  checkedAt: Schema.NullOr(Schema.Number),
  everyMs: Schema.Number,
  durationMs: Schema.NullOr(Schema.Number),
  days: Schema.Array(UptimeDay),
});

export const ResponsePoint: Schema.Codec<Uptime.ResponsePoint> = Schema.Struct({
  ms: Schema.NullOr(Schema.Number),
  down: Schema.optionalKey(Schema.Boolean),
});

export const Incident: Schema.Codec<Uptime.Incident> = Schema.Struct({
  id: Schema.String,
  title: Schema.String,
  startedAt: Schema.Number,
  endedAt: Schema.NullOr(Schema.Number),
  steps: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      at: Schema.Number,
      tone: Schema.optionalKey(Schema.Literals(["bad", "good"])),
      text: Schema.String,
      note: Schema.optionalKey(Schema.String),
    }),
  ),
});
