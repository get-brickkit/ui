import {
  RequestsScreen,
  type RequestsScreenProps,
} from "../registry/react/requests-screen";
import { defineExample } from "./define";

export default defineExample<RequestsScreenProps>({
  states: [
    // It moves by itself without `paused`, and no two pictures are the same.
    {
      id: "paused",
      title: "Paused",
      meaning: "The screen stays as it is.",
      cause: "`paused` is set",
      props: { paused: true },
      shows: ["Requests", "Request log", "Filters", "Error rate", "Slowest 5%"],
    },
  ],
  View: RequestsScreen,
  code: {
    imports: `import { RequestsScreen } from "@/components/brick/requests-screen";`,
    data: {},
    body: (props) => `return <RequestsScreen ${props} />;`,
  },
});
