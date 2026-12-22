import { plural } from "~registry/core/format";
import type { TraceEntry } from "~registry/core/run-controller";

/** One line of the log: a burst of events of one type, or a connection event. */
export type LogLine =
  | {
      id: number;
      kind: "events";
      event: string;
      from: number;
      to: number;
      applied: number;
      duplicates: number;
      held: number;
      waitingFor: number;
    }
  | { id: number; kind: "connect"; afterSeq: number }
  | { id: number; kind: "drop"; message: string };

const KEEP = 60;

/** Adds an entry, newest line first. Text arrives in many small events, so a burst shares a line. */
export function addToLog(lines: readonly LogLine[], entry: TraceEntry) {
  const [last, ...rest] = lines;
  const id = (last?.id ?? 0) + 1;
  if (entry.type === "connect") {
    const line: LogLine = { id, kind: "connect", afterSeq: entry.afterSeq };
    return [line, ...lines].slice(0, KEEP);
  }
  if (entry.type === "drop") {
    const message =
      entry.message ??
      (entry.reason === "closed" ? "The server closed the stream." : "");
    const line: LogLine = { id, kind: "drop", message };
    return [line, ...lines].slice(0, KEEP);
  }
  const counts = {
    applied: entry.outcome === "applied" ? 1 + entry.released : 0,
    duplicates: entry.outcome === "duplicate" ? 1 : 0,
    held: entry.outcome === "held" ? 1 : 0,
  };
  if (last?.kind === "events" && last.event === entry.event) {
    const line: LogLine = {
      ...last,
      from: Math.min(last.from, entry.seq),
      to: Math.max(last.to, entry.seq),
      applied: last.applied + counts.applied,
      duplicates: last.duplicates + counts.duplicates,
      held: last.held + counts.held,
      waitingFor: entry.outcome === "held" ? entry.waitingFor : last.waitingFor,
    };
    return [line, ...rest];
  }
  const line: LogLine = {
    id,
    kind: "events",
    event: entry.event,
    from: entry.seq,
    to: entry.seq,
    waitingFor: entry.waitingFor,
    ...counts,
  };
  return [line, ...lines].slice(0, KEEP);
}

export function outcomeText(line: Extract<LogLine, { kind: "events" }>) {
  return [
    line.applied > 0 ? `${line.applied} applied` : null,
    line.duplicates > 0
      ? `${plural(line.duplicates, "duplicate")} ignored`
      : null,
    line.held > 0
      ? `${line.held} held back, waiting for ${line.waitingFor}`
      : null,
  ]
    .filter(Boolean)
    .join(", ");
}
