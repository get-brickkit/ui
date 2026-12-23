import { defineExample } from "./define";
import type { Submission } from "../registry/core/approval";
import type { Connection } from "../registry/core/run-controller";
import type { RunState } from "../registry/core/run-state";
import { AgentRunScreen } from "../registry/react/agent-run-screen";
import {
  approved,
  attempt,
  play,
  retrying,
  rolledBack,
  seconds,
  waiting,
  withGap,
} from "./fixtures";

type Props = {
  run: RunState | null;
  connection?: Connection;
  submissions?: Record<string, Submission>;
  error?: string;
  now?: number;
};

export default defineExample<Props>({
  states: [
    {
      id: "approval",
      title: "Waiting for approval",
      meaning: "The card stays at the top until the run has its answer.",
      cause: "`approval.requested`",
      props: {
        run: play(waiting),
        connection: { status: "live" },
        now: seconds(28),
      },
      shows: ["Checkout errors after deploy", "Live", "Expires in 1:48"],
      buttons: ["Approve", "Deny"],
    },
    {
      id: "running",
      title: "Running",
      meaning: "The newest step is open until you select another.",
      cause: "`tool.attempt.started`",
      props: {
        run: play([...approved, attempt(25, 1)]),
        connection: { status: "live" },
        now: seconds(33),
      },
      shows: ["Running", "Newest step", "Attempt 1 is running"],
    },
    {
      id: "reconnecting",
      title: "Reconnecting",
      meaning: "The stream dropped. What is on screen stays, and may be old.",
      cause: "`onError` or `onClose` before the run is over",
      props: {
        run: play(waiting),
        connection: {
          status: "reconnecting",
          reason: "error",
          message: "The connection was reset.",
          attempt: 2,
          since: seconds(24),
          retryAt: seconds(30),
        },
        now: seconds(28),
      },
      shows: ["Reconnecting", "Last seen running", "Not updated for 4s."],
      buttons: ["Connect now", "Approve"],
    },
    {
      id: "catching-up",
      title: "Catching up",
      meaning: "An event is missing, so the later ones are held back.",
      cause: "An event with a `seq` that skips ahead",
      props: {
        run: withGap(waiting, 14),
        connection: { status: "live" },
        now: seconds(18),
      },
      shows: ["Catching up", "Waiting for event 14.", "held back"],
    },
    {
      id: "finished",
      title: "Finished",
      meaning: "The run is over and the stream is closed.",
      cause: "`run.finished`",
      props: {
        run: play([...rolledBack, [41, { type: "run.finished" }]]),
        connection: { status: "closed" },
      },
      shows: ["Finished", "41.0s", "Checkout is back to normal."],
      hides: ["Live", "Newest step"],
    },
    {
      id: "failed",
      title: "Failed",
      meaning: "The run gave up, and says why.",
      cause: "`run.failed`",
      props: {
        run: play([
          ...retrying,
          [35, { type: "run.failed", error: "Out of budget." }],
        ]),
        connection: { status: "closed" },
      },
      shows: ["Failed", "Out of budget."],
    },
    {
      id: "cancelled",
      title: "Cancelled",
      meaning: "Somebody stopped the run.",
      cause: "`run.cancelled`",
      props: {
        run: play([
          ...waiting,
          [30, { type: "run.cancelled", reason: "Stopped by Sam." }],
        ]),
        connection: { status: "closed" },
      },
      shows: ["Cancelled", "Stopped by Sam."],
      hides: ["Approve"],
    },
    {
      id: "empty",
      title: "No steps",
      meaning: "The run has started and has done nothing yet.",
      cause: "`run.started`",
      props: {
        run: play([[0, { type: "run.started" }]]),
        connection: { status: "live" },
        now: seconds(1),
      },
      shows: ["No steps yet"],
    },
    {
      id: "loading",
      title: "Loading",
      meaning: "The run is not here yet.",
      cause: "`run` is null",
      props: { run: null },
      shows: ["Loading the run"],
    },
    {
      id: "error",
      title: "Failed to load",
      meaning: "The run could not be read.",
      cause: "`error` is set",
      props: { run: null, error: "The server answered 500." },
      shows: ["Could not load the run"],
    },
  ],
  View: (props) => (
    <AgentRunScreen {...props} onDecide={() => {}} onReconnect={() => {}} />
  ),
  code: {
    imports:
      'import { AgentRunScreen } from "@/components/brick/agent-run-screen";',
    data: {
      run: ["RunState", "core/run-state"],
      connection: ["Connection", "core/run-controller"],
    },
    body: (props) =>
      `return <AgentRunScreen ${props} onDecide={(callId, decision) => console.log(callId, decision)} onReconnect={() => {}} />`,
  },
});
