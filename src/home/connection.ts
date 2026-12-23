import type { LogLine } from "~registry/core/logs";
import {
  advanceLog,
  firstLog,
  moveLogTo,
  type ShopLog,
} from "~registry/core/logs-example";

export type Connection = {
  readonly log: ShopLog;
  readonly connected: boolean;
  /** Every line of the server, each once. */
  readonly sent: readonly LogLine[];
  /** What came over the connection, some of it twice. */
  readonly heard: readonly LogLine[];
  readonly twice: number;
};

const FIRST = 12;
/** A server that is not sure what arrived sends the last ones again. */
const AGAIN = 3;

export function begin(now: number): Connection {
  const moved = moveLogTo(firstLog, now, 1);
  // Far from the outage of the example, so only the connection breaks.
  const log = advanceLog({ ...moved, origin: Infinity }, now);
  const sent = log.lines.slice(-FIRST);
  return { log, connected: true, sent, heard: sent, twice: 0 };
}

export function hear(was: Connection, now: number): Connection {
  const log = advanceLog(was.log, now);
  if (log === was.log) return was;
  const before = new Set(was.log.lines.map(({ id }) => id));
  const lines = log.lines.filter(({ id }) => !before.has(id));
  return {
    ...was,
    log,
    sent: [...was.sent, ...lines],
    heard: was.connected ? [...was.heard, ...lines] : was.heard,
  };
}

export const drop = (was: Connection): Connection => ({
  ...was,
  connected: false,
});

export function reconnect(was: Connection): Connection {
  if (was.connected) return was;
  const last = was.sent.findIndex(({ id }) => id === was.heard.at(-1)!.id);
  return {
    ...was,
    connected: true,
    heard: [...was.heard, ...was.sent.slice(last + 1 - AGAIN)],
    twice: was.twice + AGAIN,
  };
}
