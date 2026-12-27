import type { FailedGroup } from "../registry/core/jobs";
import { FailedJobs } from "../registry/react/failed-jobs";
import { defineExample } from "./define";
import { AFTER, GROUPS, NOW } from "./jobs";

type Props = {
  groups: FailedGroup[];
  now?: number;
  asked?: string[];
  loading?: boolean;
  error?: string;
};
const nothing = () => {};

export default defineExample<Props>({
  states: [
    {
      id: "failed",
      title: "Two reasons",
      meaning:
        "One button runs a whole group again. A group that cannot work has none.",
      cause:
        "`groups` has one for each reason. `hopeless` takes the button away",
      props: { groups: GROUPS, now: NOW },
      shows: [
        "42 jobs",
        "It still happens, the last time 4s ago.",
        "Running these again will not help.",
      ],
      buttons: ["Run all 38 again"],
    },
    {
      id: "asked",
      title: "Asked to run again",
      meaning: "The jobs count as failed until your server has taken them.",
      cause: "`asked` has the reason of the group",
      props: { groups: GROUPS, now: NOW, asked: [GROUPS[0]!.reason] },
      shows: ["38"],
      busy: ["Asked"],
    },
    {
      id: "again",
      title: "Ran again",
      meaning: "It says how many worked, and how many are still to come.",
      cause: "The group has a `rerun`",
      props: { groups: AFTER, now: NOW },
      shows: ["38 jobs ran again: 31 worked, 3 failed again, 4 still to come."],
      buttons: ["Run all 3 again"],
    },
    {
      id: "nothing",
      title: "Nothing failed",
      meaning: "There is nothing to do.",
      cause: "`groups` is empty",
      props: { groups: [], now: NOW },
      shows: ["Nothing failed"],
    },
    {
      id: "loading",
      title: "Loading",
      meaning: "The groups are not here yet.",
      cause: "`loading` is set",
      props: { groups: [], loading: true },
      shows: ["Loading what failed"],
    },
    {
      id: "error",
      title: "Failed to load",
      meaning: "The groups could not be read.",
      cause: "`error` is set",
      props: { groups: [], error: "The server answered 500." },
      shows: ["Could not load what failed"],
      buttons: ["Try again"],
    },
  ],
  View: (props) => (
    <FailedJobs
      {...props}
      onRunAgain={nothing}
      onLook={nothing}
      onRetry={props.error ? nothing : undefined}
    />
  ),
  code: {
    imports: `import { FailedJobs } from "@/components/brick/failed-jobs";`,
    data: { groups: ["FailedGroup[]", "core/jobs"] },
    body: (props) =>
      `return <FailedJobs ${props}${/ error=/.test(props) ? " onRetry={() => {}}" : ""} onRunAgain={(reason) => console.log(reason)} onLook={(reason) => console.log(reason)} />;`,
  },
});
