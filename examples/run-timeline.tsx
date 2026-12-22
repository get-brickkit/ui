import { defineExample } from "./define";
import type { RunState } from "../registry/core/run-state";
import { RunTimeline } from "../registry/react/run-timeline";
import {
  approved,
  attempt,
  play,
  retrying,
  rolledBack,
  seconds,
  waiting,
} from "./fixtures";

type Props = {
  run: RunState | null;
  value?: string | null;
  error?: string;
  now?: number;
};

export default defineExample<Props>({
  states: [
    {
      id: "running",
      title: "Running",
      meaning: "A step is under way, and its bar grows.",
      cause: "`tool.attempt.started`",
      props: { run: play([...approved, attempt(25, 1)]), now: seconds(33) },
      shows: ["Roll back checkout", "Search the logs", "19.0s"],
    },
    {
      id: "waiting",
      title: "Waiting for approval",
      meaning:
        "The striped part is time a person takes, not time a tool takes.",
      cause: "`approval.requested`",
      props: { run: play(waiting), now: seconds(28) },
      shows: ["Roll back checkout", "Needs approval"],
    },
    {
      id: "retrying",
      title: "Retrying",
      meaning: "Each attempt has a bar and a row. The dashed line is the wait.",
      cause: "`tool.attempt.failed` with `retryAt`",
      props: { run: play(retrying), now: seconds(32) },
      shows: ["Attempt 1", "Retrying soon"],
    },
    {
      id: "finished",
      title: "Finished",
      meaning: "Nothing moves any more.",
      cause: "`run.finished`",
      props: {
        run: play([...rolledBack, [41, { type: "run.finished" }]]),
        value: "tool:call_7",
      },
      shows: ["Attempt 1", "Attempt 2", "Done on attempt 2"],
    },
    {
      id: "cancelled",
      title: "Cancelled",
      meaning: "Open steps end where the run ended.",
      cause: "`run.cancelled`",
      props: {
        run: play([...waiting, [30, { type: "run.cancelled" }]]),
      },
      shows: ["Stopped with the run"],
    },
    {
      id: "empty",
      title: "No steps",
      meaning: "The run has started and has done nothing yet.",
      cause: "`run.started`",
      props: { run: play([[0, { type: "run.started" }]]), now: seconds(1) },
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
      shows: ["Could not load the run", "The server answered 500."],
    },
  ],
  View: (props) => <RunTimeline {...props} />,
  code: {
    imports: 'import { RunTimeline } from "@/components/brick/run-timeline";',
    data: { run: ["RunState", "core/run-state"] },
    body: (props) => `return <RunTimeline ${props} />`,
  },
});
