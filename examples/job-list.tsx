import { useState } from "react";
import { findJobs, type Job, type JobState } from "../registry/core/jobs";
import { JobList } from "../registry/react/job-list";
import { defineExample } from "./define";
import { JOBS, NOW, STALLED } from "./jobs";

type Props = {
  jobs: Job[];
  firstOpen?: string;
  firstState?: JobState;
  now?: number;
  loading?: boolean;
  error?: string;
};
const nothing = () => {};

function View({ firstOpen, firstState, jobs, ...props }: Props) {
  const [openId, setOpenId] = useState<string | null>(firstOpen ?? null);
  const [state, setState] = useState<JobState | null>(firstState ?? null);
  const [search, setSearch] = useState("");
  return (
    <JobList
      {...props}
      jobs={search ? findJobs(jobs, search, null) : jobs}
      state={state}
      onStateChange={setState}
      search={search}
      onSearchChange={setSearch}
      onShowAll={
        search || state
          ? () => {
              setSearch("");
              setState(null);
            }
          : undefined
      }
      openId={openId}
      onOpenChange={setOpenId}
      detail={
        <p className="px-4 pt-1 pb-6 text-sm text-muted-foreground @3xl:px-8">
          What you put here opens in its place.
        </p>
      }
      onRetry={props.error ? nothing : undefined}
    />
  );
}

export default defineExample<Props>({
  states: [
    {
      id: "jobs",
      title: "All that started",
      meaning:
        "Every job is there once, also when it ran twice. A new try does not move it.",
      cause: "`state` is null",
      props: { jobs: JOBS, now: NOW },
      shows: [
        "The latest start first",
        "Another worker takes over in 14s. worker-2 stopped answering",
        "Try 3 in 42s",
        "Ran twice, after a worker went away",
        "Gave up after 4 tries",
      ],
    },
    {
      id: "open",
      title: "Job open",
      meaning: "A job opens in its place, and the order stays until it closes.",
      cause: "`openId` is its id. You press a job, or Enter on it",
      props: { jobs: JOBS, now: NOW, firstOpen: STALLED.id },
      shows: [
        "What you put here opens in its place.",
        "The order stays while you read",
      ],
    },
    {
      id: "waiting",
      title: "One state",
      meaning: "The ones that wait are in the order that they run in.",
      cause: "`state` is `waiting`",
      props: { jobs: JOBS, now: NOW, firstState: "waiting" },
      shows: ["The next one first", "Waits for"],
      hides: ["Gave up after 4 tries"],
    },
    {
      id: "nothing",
      title: "None of this state",
      meaning: "No job is in this state at the moment.",
      cause: "No job has the `state`",
      props: { jobs: [STALLED], now: NOW, firstState: "failed" },
      shows: ["No job is here now"],
      buttons: ["Show all jobs"],
    },
    {
      id: "empty",
      title: "No jobs",
      meaning: "Nothing has started yet.",
      cause: "`jobs` is empty",
      props: { jobs: [], now: NOW },
      shows: ["No jobs yet"],
    },
    {
      id: "loading",
      title: "Loading",
      meaning: "The jobs are not here yet.",
      cause: "`loading` is set",
      props: { jobs: [], loading: true },
      shows: ["Loading the jobs"],
    },
    {
      id: "stale",
      title: "Not up to date",
      meaning: "The last jobs stay, and it says that they are old.",
      cause: "`error` is set, and there are jobs",
      props: { jobs: JOBS, now: NOW, error: "The server answered 500." },
      shows: ["Not up to date: The server answered 500.", "Try 3 in 42s"],
      buttons: ["Try again"],
    },
    {
      id: "error",
      title: "Failed to load",
      meaning: "The jobs could not be read.",
      cause: "`error` is set, and there are no jobs",
      props: { jobs: [], error: "The server answered 500." },
      shows: ["Could not load the jobs"],
      buttons: ["Try again"],
    },
  ],
  View,
  code: {
    imports: `import { useState } from "react";
import { JobList } from "@/components/brick/job-list";
import { findJobs, type JobState } from "@/components/brick/core/jobs";`,
    data: { jobs: ["Job[]", "core/jobs"] },
    body: (props) => {
      const [open = "", id = "null"] =
        / ?firstOpen=("[^"]*")/.exec(props) ?? [];
      const [chosen = "", first = "null"] =
        / ?firstState=("[^"]*")/.exec(props) ?? [];
      const rest = props
        .replace(open, "")
        .replace(chosen, "")
        .replace("jobs={jobs}", "jobs={findJobs(jobs, search, null)}");
      return `const [openId, setOpenId] = useState<string | null>(${id});
const [state, setState] = useState<JobState | null>(${first});
const [search, setSearch] = useState("");
return <JobList ${rest}${/ error=/.test(props) ? " onRetry={() => {}}" : ""} state={state} onStateChange={setState} search={search} onSearchChange={setSearch} onShowAll={search || state ? () => { setSearch(""); setState(null); } : undefined} openId={openId} onOpenChange={setOpenId} detail={<p>More about it</p>} />;`;
    },
  },
});
