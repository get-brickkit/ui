import type { Schedule } from "../registry/core/jobs";
import { JobSchedule } from "../registry/react/job-schedule";
import { defineExample } from "./define";
import { NOW, SCHEDULES } from "./jobs";

type Props = {
  schedules: Schedule[];
  now?: number;
  asked?: string[];
  loading?: boolean;
  error?: string;
};
const nothing = () => {};

export default defineExample<Props>({
  states: [
    {
      id: "missed",
      title: "One never started",
      meaning:
        "A run that never started leaves an empty box, because it leaves no error anywhere.",
      cause: "A run has the state `missed`, or the last ones are `failed`",
      props: { schedules: SCHEDULES, now: NOW },
      shows: ["Never started", "The last 2 failed", "Every hour"],
      buttons: ["Run the missed one nightly-report", "Run now sync-stock"],
    },
    {
      id: "asked",
      title: "Asked to run",
      meaning: "The box stays empty until your server has started it.",
      cause: "`asked` has the id",
      props: { schedules: SCHEDULES, now: NOW, asked: ["nightly-report"] },
      shows: ["Never started"],
      busy: ["Asked nightly-report"],
    },
    {
      id: "off",
      title: "Switched off",
      meaning: "It does not run by itself.",
      cause: "`nextAt` is null",
      props: {
        schedules: [{ ...SCHEDULES[2]!, nextAt: null }],
        now: NOW,
      },
      shows: ["Switched off"],
    },
    {
      id: "empty",
      title: "No schedule",
      meaning: "Nothing runs by the clock.",
      cause: "`schedules` is empty",
      props: { schedules: [], now: NOW },
      shows: ["Nothing runs by the clock"],
    },
    {
      id: "loading",
      title: "Loading",
      meaning: "The schedule is not here yet.",
      cause: "`loading` is set",
      props: { schedules: [], loading: true },
      shows: ["Loading the schedule"],
    },
    {
      id: "error",
      title: "Failed to load",
      meaning: "The schedule could not be read.",
      cause: "`error` is set",
      props: { schedules: [], error: "The server answered 500." },
      shows: ["Could not load the schedule"],
      buttons: ["Try again"],
    },
  ],
  View: (props) => (
    <JobSchedule
      {...props}
      onRun={nothing}
      onRetry={props.error ? nothing : undefined}
    />
  ),
  code: {
    imports: `import { JobSchedule } from "@/components/brick/job-schedule";`,
    data: { schedules: ["Schedule[]", "core/jobs"] },
    body: (props) =>
      `return <JobSchedule ${props}${/ error=/.test(props) ? " onRetry={() => {}}" : ""} onRun={(id, missedAt) => console.log(id, missedAt)} />;`,
  },
});
