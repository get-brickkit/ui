import {
  JobsScreen,
  type JobsScreenProps,
} from "../registry/react/jobs-screen";
import { defineExample } from "./define";

export default defineExample<JobsScreenProps>({
  states: [
    // It moves by itself without `paused`, and no two pictures are the same.
    {
      id: "paused",
      title: "Paused",
      meaning: "The screen stays as it is.",
      cause: "`paused` is set, so nobody can press what asks the server",
      props: { paused: true },
      shows: [
        "receipts is 6 minutes behind",
        "more come in than go out",
        "Paused 20 minutes ago by Li",
        "The order stays while you read",
        "It gives up after 4 tries.",
        "The mail server refused it",
        "Never started",
      ],
    },
  ],
  View: JobsScreen,
  code: {
    imports: `import { JobsScreen } from "@/components/brick/jobs-screen";`,
    data: {},
    body: (props) => `return <JobsScreen ${props} />;`,
  },
});
