import {
  RequestsScreen,
  type RequestsScreenProps,
} from "../registry/react/requests-screen";
import { defineExample } from "./define";

export default defineExample<RequestsScreenProps>({
  states: [
    {
      id: "live",
      title: "Live",
      meaning: "Requests come in all the time.",
      cause: "`paused` is left out",
      props: {},
      shows: ["Requests", "Request log", "Filters", "Error rate", "Slowest 5%"],
    },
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
