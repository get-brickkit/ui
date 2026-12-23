import type { RunEventBody } from "~registry/core/run-events";
import { emptyRun, reduceRun, type RunState } from "~registry/core/run-state";

/** Epoch milliseconds between the events of a small run. */
const STEP_MS = 200;

/** Adds events to a small run that only shows one call. */
export const extend = (run: RunState, events: RunEventBody[]): RunState =>
  events.reduce(
    (state, body) =>
      reduceRun(state, {
        seq: state.lastSeq + 1,
        at: state.lastSeq * STEP_MS,
        ...body,
      }),
    run,
  );
export const runWith = (events: RunEventBody[]) =>
  extend(emptyRun("small"), events);
