import type { Job } from "../registry/core/jobs";
import { JobDetails } from "../registry/react/job-details";
import { defineExample } from "./define";
import { FAILED, NOW, RETRYING, STALLED, TWICE, WAITING } from "./jobs";

type Props = {
  job: Job | null;
  ahead?: number;
  now?: number;
  asked?: "stop" | "now" | "again";
  error?: string;
};
const nothing = () => {};

export default defineExample<Props>({
  states: [
    {
      id: "retrying",
      title: "Trying again",
      meaning: "The tries and the time between them are on one line of time.",
      cause: "The job has the state `retrying`, and `nextAt` is its next try",
      props: { job: RETRYING, now: NOW },
      shows: ["Try 3 in 42s", "It gives up after 4 tries.", "42s left"],
      buttons: ["Stop it", "Try now"],
    },
    {
      id: "asked",
      title: "Asked to try now",
      meaning: "Nothing has changed until your server says so.",
      cause: "`asked` is `now`",
      props: { job: RETRYING, now: NOW, asked: "now" },
      shows: ["Try 3 in 42s"],
      busy: ["Stop it", "Asked"],
    },
    {
      id: "stalled",
      title: "Worker lost",
      meaning:
        "Nobody knows how far it came, so it does not say that it failed.",
      cause: "The job has the state `stalled`, and its last try is `lost`",
      props: { job: STALLED, now: NOW },
      shows: ["Nobody works on it now", "Lost", "It may have finished."],
      hides: ["Failed", "Stop it"],
    },
    {
      id: "twice",
      title: "Ran twice",
      meaning: "Another worker took it over, and that one finished.",
      cause: "A try that is not the last one is `lost`",
      props: { job: TWICE, now: NOW },
      shows: ["It ran twice, because a worker went away", "Lost", "Worked"],
    },
    {
      id: "failed",
      title: "Failed",
      meaning: "It is not tried again by itself.",
      cause: "The job has the state `failed`",
      props: { job: FAILED, now: NOW },
      shows: ["It gave up after 4 tries.", "The mail server refused it"],
      buttons: ["Run again"],
    },
    {
      id: "waiting",
      title: "Waiting",
      meaning: "It says how many come first, when you know it.",
      cause: "The job has the state `waiting`, and `ahead` is set",
      props: { job: WAITING, now: NOW, ahead: 12 },
      shows: ["Waiting for its turn", "12 jobs in receipts come first."],
      buttons: ["Stop it"],
    },
    {
      id: "loading",
      title: "Loading",
      meaning: "The job is not here yet.",
      cause: "`job` is null",
      props: { job: null },
      shows: ["Loading the job"],
    },
    {
      id: "error",
      title: "Failed to load",
      meaning: "The job could not be read.",
      cause: "`error` is set",
      props: { job: null, error: "The server answered 500." },
      shows: ["Could not load the job"],
      buttons: ["Try again"],
    },
  ],
  View: (props) => (
    <JobDetails
      {...props}
      onAction={nothing}
      onRetry={props.error ? nothing : undefined}
    />
  ),
  code: {
    imports: `import { JobDetails } from "@/components/brick/job-details";`,
    data: { job: ["Job", "core/jobs"] },
    body: (props) =>
      `return <JobDetails ${props}${/ error=/.test(props) ? " onRetry={() => {}}" : ""} onAction={(action) => console.log(action)} />;`,
  },
});
