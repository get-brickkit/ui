import {
  UptimeScreen,
  type UptimeScreenProps,
} from "../registry/react/uptime-screen";
import { defineExample } from "./define";

export default defineExample<UptimeScreenProps>({
  states: [
    // It moves by itself without `paused`, and no two pictures are the same.
    {
      id: "paused",
      title: "Paused",
      meaning: "The screen stays as it is.",
      cause: "`paused` is set",
      props: { paused: true },
      shows: [
        "Payments is down",
        "The other five services answer.",
        "Services",
        "No answer",
        "Incidents",
        "Ana is looking at it",
      ],
    },
  ],
  View: UptimeScreen,
  code: {
    imports: `import { UptimeScreen } from "@/components/brick/uptime-screen";`,
    data: {},
    body: (props) => `return <UptimeScreen ${props} />;`,
  },
});
