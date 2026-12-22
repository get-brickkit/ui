import type { TraceEntry } from "@/components/brick/core/run-controller";

/** Pass it to `useAgentRun` as `onTrace`. */
export function logTrace(entry: TraceEntry) {
  switch (entry.type) {
    case "event":
      console.log(entry.seq, entry.event, entry.outcome);
      break;
    case "connect":
      console.log(`Connected, asked for events after ${entry.afterSeq}`);
      break;
    case "drop":
      console.log(`Dropped (${entry.reason})`, entry.message);
      break;
  }
}
