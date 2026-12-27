import { Schema } from "effect";
import * as Jobs from "../core/jobs";

export const JobState = Schema.Literals(Jobs.JOB_STATES);
export const JobAction = Schema.Literals(["stop", "now", "again"]);

export const Job: Schema.Codec<Jobs.Job> = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  queue: Schema.String,
  state: JobState,
  addedAt: Schema.Number,
  tries: Schema.Array(
    Schema.Struct({
      startedAt: Schema.Number,
      endedAt: Schema.NullOr(Schema.Number),
      worker: Schema.optionalKey(Schema.String),
      error: Schema.optionalKey(Schema.String),
      lost: Schema.optionalKey(Schema.Boolean),
    }),
  ),
  maxTries: Schema.optionalKey(Schema.Number),
  nextAt: Schema.optionalKey(Schema.Number),
  progress: Schema.optionalKey(Schema.Number),
  data: Schema.optionalKey(Schema.Record(Schema.String, Schema.Json)),
});

const count = Schema.Number;
export const JobCounts: Schema.Codec<Jobs.JobCounts> = Schema.Struct({
  running: count,
  stalled: count,
  retrying: count,
  waiting: count,
  failed: count,
  done: count,
  stopped: count,
});

export const JobQueue: Schema.Codec<Jobs.JobQueue> = Schema.Struct({
  name: Schema.String,
  waiting: Schema.Number,
  oldestAt: Schema.NullOr(Schema.Number),
  running: Schema.Number,
  size: Schema.optionalKey(Schema.Number),
  failed: Schema.Number,
  paused: Schema.NullOr(
    Schema.Struct({
      at: Schema.Number,
      by: Schema.optionalKey(Schema.String),
    }),
  ),
  history: Schema.Array(Schema.Number),
});

export const FailedGroup: Schema.Codec<Jobs.FailedGroup> = Schema.Struct({
  reason: Schema.String,
  count: Schema.Number,
  firstAt: Schema.Number,
  lastAt: Schema.Number,
  hopeless: Schema.optionalKey(Schema.Boolean),
  rerun: Schema.optionalKey(
    Schema.NullOr(
      Schema.Struct({
        total: Schema.Number,
        worked: Schema.Number,
        failed: Schema.Number,
      }),
    ),
  ),
});

export const Schedule: Schema.Codec<Jobs.Schedule> = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  every: Schema.String,
  nextAt: Schema.NullOr(Schema.Number),
  runs: Schema.Array(
    Schema.Struct({
      at: Schema.Number,
      state: Schema.Literals([
        "done",
        "failed",
        "missed",
        "skipped",
        "running",
      ]),
      durationMs: Schema.optionalKey(Schema.Number),
      note: Schema.optionalKey(Schema.String),
    }),
  ),
});
