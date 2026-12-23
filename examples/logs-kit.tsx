import {
  LogsScreen,
  type LogsScreenProps,
} from "../registry/react/logs-screen";
import { defineExample } from "./define";

export default defineExample<LogsScreenProps>({
  states: [
    // It moves by itself without `paused`, and no two pictures are the same.
    {
      id: "paused",
      title: "Paused",
      meaning: "The screen stays as it is.",
      cause: "`paused` is set",
      props: { paused: true },
      shows: ["Error", "Warning", "All services", "order placed", "Paused"],
    },
  ],
  // On this site a trace is on the screen of the Requests kit.
  View: (props) => <LogsScreen traceUrl="/kits/requests" {...props} />,
  code: {
    imports: `import { LogsScreen } from "@/components/brick/logs-screen";`,
    data: {},
    body: (props) => `return <LogsScreen ${props} />;`,
  },
});
