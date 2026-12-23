import {
  IncidentTimeline,
  type IncidentTimelineProps,
} from "../registry/react/incident-timeline";
import { defineExample } from "./define";
import { INCIDENTS, NOW, PAST_INCIDENTS } from "./uptime";

type Props = Omit<IncidentTimelineProps, "onRetry">;
const nothing = () => {};

export default defineExample<Props>({
  states: [
    {
      id: "open",
      title: "Going on",
      meaning: "The newest step is on top, and the time goes on.",
      cause: "An incident has no `endedAt`",
      props: { incidents: INCIDENTS, now: NOW },
      shows: [
        "Payments does not answer",
        "Ana is looking at it",
        "First check without an answer",
        "Orders and payments refused requests",
      ],
    },
    {
      id: "over",
      title: "Over",
      meaning: "An incident that is over says how long it lasted.",
      cause: "Every incident has an `endedAt`",
      props: { incidents: PAST_INCIDENTS, now: NOW },
      shows: ["Up again", "Down from three places"],
      hides: ["Since"],
    },
    {
      id: "empty",
      title: "No incidents",
      meaning: "Nothing has happened yet.",
      cause: "`incidents` is empty",
      props: { incidents: [] },
      shows: ["Nothing went wrong so far."],
    },
    {
      id: "loading",
      title: "Loading",
      meaning: "The incidents are not here yet.",
      cause: "`loading` is set",
      props: { incidents: [], loading: true },
      shows: ["Loading the incidents"],
      hides: ["Nothing went wrong so far."],
    },
    {
      id: "error",
      title: "Failed to load",
      meaning: "The incidents could not be read.",
      cause: "`error` is set",
      props: { incidents: [], error: "The server answered 500." },
      shows: ["Could not load the incidents"],
      buttons: ["Try again"],
    },
  ],
  View: (props) => (
    <div className="max-w-md">
      <IncidentTimeline
        {...props}
        onRetry={props.error ? nothing : undefined}
      />
    </div>
  ),
  code: {
    imports: `import { IncidentTimeline } from "@/components/brick/incident-timeline";`,
    data: { incidents: ["Incident[]", "core/uptime"] },
    body: (props) =>
      `return <IncidentTimeline ${props}${/ error=/.test(props) ? " onRetry={() => {}}" : ""} />;`,
  },
});
