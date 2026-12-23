import { Schema } from "effect";
import type * as Logs from "../core/logs";

export const LogLevel: Schema.Codec<Logs.LogLevel> = Schema.Literals([
  "error",
  "warn",
  "info",
  "debug",
]);

export const LogLine: Schema.Codec<Logs.LogLine> = Schema.Struct({
  id: Schema.String,
  at: Schema.Number,
  level: LogLevel,
  message: Schema.String,
  service: Schema.optionalKey(Schema.String),
  fields: Schema.optionalKey(Schema.Record(Schema.String, Schema.Json)),
});

export const LogBucket: Schema.Codec<Logs.LogBucket> = Schema.Struct({
  at: Schema.Number,
  error: Schema.Number,
  warn: Schema.Number,
  info: Schema.Number,
  debug: Schema.Number,
  missing: Schema.Boolean,
});
