import { useState } from "react";
import type { ApiOperation } from "../registry/core/api";
import type { RequestDraft } from "../registry/core/api-draft";
import { RequestForm } from "../registry/react/request-form";
import {
  BY_HAND,
  CREATE,
  DRAFT,
  SIGN_IN,
  TWO_ITEMS,
  WRONG,
  operationOf,
  MAKES,
  OPENAPI,
} from "./api";
import { startDraft } from "../registry/core/api-draft";
import { defineExample } from "./define";

type Props = {
  operation: ApiOperation;
  first: RequestDraft;
  sending?: boolean;
};

function View({ first, ...props }: Props) {
  const [draft, setDraft] = useState(first);
  const [marked, setMarked] = useState<string | null>(null);
  return (
    <div className="max-w-3xl">
      <RequestForm
        {...props}
        draft={draft}
        onDraftChange={setDraft}
        onSend={() => {}}
        marked={marked}
        onMark={setMarked}
      />
    </div>
  );
}

const LIST = operationOf("GET /orders");

export default defineExample<Props>({
  states: [
    {
      id: "ready",
      title: "Filled in",
      meaning: "The fields start with the examples of the document.",
      cause: "`draft` is `startDraft(operation)`",
      props: { operation: CREATE, first: DRAFT },
      shows: ["Create an order", "customerId", "EUR, USD, INR", "required"],
      buttons: ["Send", "Add another: items"],
    },
    {
      id: "items",
      title: "Two items",
      meaning: "A list grows, and an item can be taken away.",
      cause: 'Somebody pressed "Add another"',
      props: { operation: CREATE, first: TWO_ITEMS },
      shows: ["Remove item 2"],
      buttons: ["Remove item 1 of items", "Remove item 2 of items"],
    },
    {
      id: "json",
      title: "As JSON",
      meaning: "The same body, written by hand.",
      cause: "`draft.json` is a text",
      props: { operation: CREATE, first: BY_HAND },
      shows: ["Body"],
      hides: ["Who the order is for."],
    },
    {
      id: "query",
      title: "Without a body",
      meaning: "Fields that are not required can be left out.",
      cause: "The endpoint takes a query",
      props: { operation: LIST, first: startDraft(LIST) },
      shows: ["Query", "status", "From 1 to 100."],
    },
    {
      id: "wrong",
      title: "Something is wrong",
      meaning:
        "Press Send. Each mistake is named beside its field, and the first one gets the focus.",
      cause: "`draft` has a mistake, and somebody pressed Send",
      props: { operation: CREATE, first: WRONG },
      shows: ["Create an order"],
    },
    {
      id: "secret",
      title: "A password",
      meaning: "What is typed is hidden, here and in the code.",
      cause: "The document calls the field a password",
      props: { operation: SIGN_IN, first: startDraft(SIGN_IN) },
      shows: ["Sign in", "password"],
    },
    {
      id: "sending",
      title: "Sending",
      meaning: "Another request has to wait for this one.",
      cause: "`sending` is set",
      props: { operation: CREATE, first: DRAFT, sending: true },
      shows: ["Sending"],
      busy: ["Sending"],
    },
  ],
  View,
  code: {
    imports: `import { useState } from "react";
import { readOperation } from "@/components/brick/core/api";
import { startDraft } from "@/components/brick/core/api-draft";
import { RequestForm } from "@/components/brick/request-form";
${OPENAPI}`,
    data: { operation: MAKES.operation },
    body: (props) => {
      const rest = props.replace(/ first=\{\{.*\}\}/, "");
      return `const [draft, setDraft] = useState(() => startDraft(operation));
return <RequestForm ${rest} draft={draft} onDraftChange={setDraft} onSend={(call) => console.log(call)} />`;
    },
  },
});
