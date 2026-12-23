import { defineExample } from "./define";
import { revealHidden } from "../registry/core/format";
import {
  connectionView,
  type Connection,
} from "../registry/core/run-controller";
import { emptyRun, type RunState } from "../registry/core/run-state";
import { Status } from "../registry/react/status";
import { play, rolledBack, seconds, waiting, withGap } from "./fixtures";

type Props = { connection: Connection; run: RunState };

const dropped = (
  reason: "error" | "closed" | "gap",
  message: string | null,
): Connection => ({
  status: "reconnecting",
  reason,
  message,
  attempt: 1,
  since: seconds(24),
  retryAt: seconds(30),
});

export default defineExample<Props>({
  states: [
    {
      id: "catching-up",
      title: "Catching up",
      meaning: "An event is missing. The later ones wait in `run.held`.",
      cause: "An event with a `seq` that skips ahead",
      props: { connection: { status: "live" }, run: withGap(waiting, 14) },
      shows: ["Catching up", "Waiting for event 14."],
    },
    {
      id: "live",
      title: "Live",
      meaning: "Events arrive, and none is missing.",
      cause: "`onOpen`, or the first event",
      props: { connection: { status: "live" }, run: play(waiting) },
      shows: ["Live"],
    },
    {
      id: "connecting",
      title: "Connecting",
      meaning: "The stream is being opened for the first time.",
      cause: "The hook starts, or `runId` changes",
      props: { connection: { status: "connecting" }, run: emptyRun("run_42") },
      shows: ["Connecting"],
    },
    {
      id: "error",
      title: "Dropped",
      meaning: "The stream broke. The next try starts after the last event.",
      cause: "`onError`",
      props: {
        connection: dropped("error", "The connection was reset."),
        run: play(waiting),
      },
      shows: ["Reconnecting", "The connection was reset."],
    },
    {
      id: "closed-early",
      title: "Closed early",
      meaning: "The server ended the stream before the run was over.",
      cause: "`onClose` while the run is open",
      props: { connection: dropped("closed", null), run: play(waiting) },
      shows: ["Reconnecting", "This may be out of date."],
    },
    {
      id: "gap",
      title: "Lost an event",
      meaning: "A missing event never came, so the stream is opened again.",
      cause: "`gapTimeoutMs` passes",
      props: {
        connection: dropped("gap", "Event 14 did not arrive."),
        run: withGap(waiting, 14),
      },
      shows: ["Reconnecting", "Event 14 did not arrive."],
    },
    {
      id: "closed",
      title: "Closed",
      meaning: "The run is over. Nothing connects again.",
      cause: "`run.finished`, `run.failed` or `run.cancelled`",
      props: {
        connection: { status: "closed" },
        run: play([...rolledBack, [41, { type: "run.finished" }]]),
      },
      shows: ["Closed"],
    },
  ],
  View: Readout,
  code: {
    imports: `import { revealHidden } from "@/components/brick/core/format";
import { connectionView } from "@/components/brick/core/run-controller";
import { Status } from "@/components/brick/status";`,
    data: {
      run: ["RunState", "core/run-state"],
      connection: ["Connection", "core/run-controller"],
    },
    body: () => `
      const view = connectionView(connection, run);
      return (
        <div>
          <Status tone={view.tone} mark={view.mark} label={view.label} />
          <p>Last event applied: {run.lastSeq}</p>
          <p>Events held back: {run.held.length}</p>
          <p>{revealHidden(view.message ?? "")}</p>
        </div>
      )`,
  },
});

/** What `useAgentRun` knows, as a small table. */
function Readout({ connection, run }: Props) {
  const view = connectionView(connection, run);
  return (
    <dl className="grid grid-cols-[auto_1fr] items-center gap-x-6 gap-y-2 rounded-lg border border-border bg-card p-4 text-sm">
      <dt className="text-muted-foreground">Connection</dt>
      <dd>
        <Status tone={view.tone} mark={view.mark} label={view.label} />
      </dd>
      <dt className="text-muted-foreground">Last event applied</dt>
      <dd className="tabular-nums">{run.lastSeq}</dd>
      <dt className="text-muted-foreground">Events held back</dt>
      <dd className="tabular-nums">{run.held.length}</dd>
      <dt className="text-muted-foreground">Message</dt>
      <dd>{revealHidden(view.message ?? "Nothing to say.")}</dd>
    </dl>
  );
}
