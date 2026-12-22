import type { RunSnapshot } from "~registry/core/run-controller";
import type { RunEvent, RunEventBody } from "~registry/core/run-events";
import { isRunOver, type RunState } from "~registry/core/run-state";

/*
 * The run in the section about the network: one tool call in sixteen events.
 * Almost every event adds one thing that can be seen.
 */

const input = {
  customer: "Ana Ruiz",
  email: "ana@example.com",
  product: "PLT-024",
  units: 12,
  total: 940,
  city: "Rotterdam",
  carrier: "DHL",
  gift: false,
};
const callId = "order";

/** The arguments as a model writes them: one field per event. */
const fields = Object.entries(input).map(
  ([name, value], index, all): RunEventBody => ({
    type: "tool.input.delta",
    callId,
    delta: `${index === 0 ? "{" : ""}"${name}":${JSON.stringify(value)}${index === all.length - 1 ? "}" : ","}`,
  }),
);

export const STORY: ReadonlyArray<[label: string, body: RunEventBody]> = [
  ["run", { type: "run.started", title: "Order for Ana Ruiz" }],
  [
    "call",
    {
      type: "tool.started",
      callId,
      name: "orders.create",
      title: "Create the order",
    },
  ],
  ...fields.map((body): [string, RunEventBody] => ["argument", body]),
  ["input", { type: "tool.input.completed", callId, input }],
  ["attempt", { type: "tool.attempt.started", callId, attempt: 1 }],
  [
    "failure",
    {
      type: "tool.attempt.failed",
      callId,
      attempt: 1,
      error: "503 from orders.internal",
    },
  ],
  ["attempt", { type: "tool.attempt.started", callId, attempt: 2 }],
  [
    "output",
    {
      type: "tool.attempt.succeeded",
      callId,
      attempt: 2,
      output: "order 58231",
    },
  ],
  ["end", { type: "run.finished" }],
];
export const LAST = STORY.length;

/** The first events of the story, one second apart, ending at `now`. */
export const firstEvents = (count: number, now: number): RunEvent[] =>
  STORY.slice(0, count).map(([, body], index) => ({
    seq: index + 1,
    at: now - (count - index) * 1000,
    ...body,
  }));

export type Cell = {
  seq: number;
  /** `missing`: the server has it and the browser does not. */
  is: "applied" | "held" | "missing" | "ahead";
  label: string;
};

/** What became of every event, read from the state and from nothing else. */
export const cells = (
  run: RunState,
  sent: number,
  copied: ReadonlySet<number>,
): Cell[] =>
  STORY.map(([label], index) => {
    const seq = index + 1;
    if (seq <= run.lastSeq) {
      return {
        seq,
        is: "applied",
        label: copied.has(seq) ? "copy ignored" : label,
      };
    }
    if (run.held.some((event) => event.seq === seq)) {
      return { seq, is: "held", label: "held back" };
    }
    return seq <= sent
      ? { seq, is: "missing", label: "not here" }
      : { seq, is: "ahead", label };
  });

const list = (numbers: number[]) =>
  numbers.length < 2
    ? numbers.join("")
    : `${numbers.slice(0, -1).join(", ")} and ${numbers.at(-1)}`;

/** One sentence on what the screen is doing about its network. */
export function explain(
  { run, connection }: Pick<RunSnapshot, "run" | "connection">,
  sent: number,
  copied: ReadonlySet<number>,
): string {
  const next = run.lastSeq + 1;
  if (isRunOver(run)) {
    return `All ${LAST} events are here, and each was applied once.`;
  }
  if (connection.status === "reconnecting") {
    return connection.reason === "gap"
      ? `Event ${next} is still missing, so the screen asks for it again.`
      : sent > run.lastSeq
        ? `The connection is down. The server is at event ${sent}, and the screen kept ${run.lastSeq}.`
        : `The connection is down. The screen keeps what it has.`;
  }
  if (run.held.length > 0) {
    const waiting = run.held.map((event) => event.seq);
    return `Event ${next} is missing. ${list(waiting)} ${waiting.length === 1 ? "waits" : "wait"} for it.`;
  }
  if (sent > run.lastSeq) return `Event ${next} was sent and did not arrive.`;
  if (copied.has(run.lastSeq)) {
    return `Event ${run.lastSeq} came twice. The copy changed nothing.`;
  }
  return "Events have numbers. The screen applies them in order, each one once.";
}
