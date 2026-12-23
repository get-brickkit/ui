import { ApiScreen, type ApiScreenProps } from "../registry/react/api-screen";
import { defineExample } from "./define";

export default defineExample<ApiScreenProps>({
  states: [
    {
      id: "ready",
      title: "Ready",
      meaning: "The first endpoint is open, with the examples of its document.",
      cause: "Nobody has done anything yet",
      props: {},
      shows: [
        "Create an order",
        "/orders/{id}/refund",
        "$TOKEN",
        "Send the request to see the answer",
      ],
      buttons: ["Send"],
    },
  ],
  View: ApiScreen,
  code: {
    imports: `import { ApiScreen } from "@/components/brick/api-screen";`,
    data: {},
    body: (props) => `return <ApiScreen ${props} />;`,
  },
});
