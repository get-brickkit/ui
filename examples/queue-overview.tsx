import { useState } from "react";
import type { JobQueue } from "../registry/core/jobs";
import { QueueOverview } from "../registry/react/queue-overview";
import { defineExample } from "./define";
import { CALM_QUEUES, NOW, QUEUES } from "./jobs";

type Props = {
  queues: JobQueue[];
  now?: number;
  asked?: string[];
  disabled?: boolean;
  loading?: boolean;
  error?: string;
};
const nothing = () => {};

function View(props: Props) {
  const [chosen, setChosen] = useState<string | null>(null);
  return (
    <QueueOverview
      {...props}
      historyLabel="Waiting, the last 5 minutes"
      chosen={chosen}
      onChoose={setChosen}
      onPause={nothing}
      onRetry={props.error ? nothing : undefined}
    />
  );
}

export default defineExample<Props>({
  states: [
    {
      id: "behind",
      title: "One is behind",
      meaning:
        "A queue is late when its oldest job waits for more than 30 seconds. A paused one says who paused it.",
      cause: "`oldestAt` is long ago, or `paused` is set",
      props: { queues: QUEUES, now: NOW },
      shows: ["Falls behind", "6m 04s", "Paused 20 minutes ago by Li"],
      buttons: ["Pause receipts", "Go on search-index"],
    },
    {
      id: "well",
      title: "All keep up",
      meaning: "Nothing waits for long.",
      cause: "The oldest job of each queue is new",
      props: { queues: CALM_QUEUES, now: NOW },
      shows: ["Keeps up", "Nothing to do"],
      hides: ["Falls behind"],
    },
    {
      id: "asked",
      title: "Asked to pause",
      meaning:
        "The queue is not paused before your server says so, and nobody can ask twice.",
      cause: "`asked` has the name of the queue",
      props: { queues: QUEUES, now: NOW, asked: ["receipts"] },
      shows: ["Asked"],
      busy: ["Asked receipts"],
    },
    {
      id: "disconnected",
      title: "No connection",
      meaning: "The last numbers stay, and no queue can be paused or go on.",
      cause: "`disabled` is set, and `now` is the time of the numbers",
      props: { queues: QUEUES, now: NOW, disabled: true },
      shows: ["Falls behind"],
      busy: ["Pause receipts", "Pause images"],
    },
    {
      id: "empty",
      title: "No queues",
      meaning: "There is nothing to show yet.",
      cause: "`queues` is empty",
      props: { queues: [], now: NOW },
      shows: ["No queues yet"],
    },
    {
      id: "loading",
      title: "Loading",
      meaning: "The queues are not here yet.",
      cause: "`loading` is set",
      props: { queues: [], loading: true },
      shows: ["Loading the queues"],
    },
    {
      id: "error",
      title: "Failed to load",
      meaning: "The queues could not be read.",
      cause: "`error` is set",
      props: { queues: [], error: "The server answered 500." },
      shows: ["Could not load the queues"],
      buttons: ["Try again"],
    },
  ],
  View,
  code: {
    imports: `import { useState } from "react";
import { QueueOverview } from "@/components/brick/queue-overview";`,
    data: { queues: ["JobQueue[]", "core/jobs"] },
    body: (props) => `const [chosen, setChosen] = useState<string | null>(null);
return <QueueOverview ${props}${/ error=/.test(props) ? " onRetry={() => {}}" : ""} chosen={chosen} onChoose={setChosen} onPause={(name, paused) => console.log(name, paused)} />;`,
  },
});
