import { useState } from "react";
import type { ApiOperation } from "../registry/core/api";
import {
  readDraft,
  startDraft,
  type ApiCall,
} from "../registry/core/api-draft";
import type { SampleLanguage } from "../registry/core/api-samples";
import { CodeSamples } from "../registry/react/code-samples";
import { CALL, CREATE, operationOf, SIGN_IN, MAKES, OPENAPI } from "./api";
import { defineExample } from "./define";

type Props = {
  operation: ApiOperation;
  call: ApiCall;
  defaultLanguage?: SampleLanguage;
  languages?: SampleLanguage[];
};

function View(props: Props) {
  const [marked, setMarked] = useState<string | null>(null);
  return (
    <div className="max-w-2xl">
      <CodeSamples {...props} marked={marked} onMark={setMarked} />
    </div>
  );
}

const LIST = operationOf("GET /orders");
const SIGNING_IN: ApiCall = {
  path: {},
  query: {},
  header: {},
  cookie: {},
  body: { email: "ana@example.com", password: "correct horse" },
};

export default defineExample<Props>({
  states: [
    {
      id: "curl",
      title: "cURL",
      meaning: "A command for a terminal.",
      cause: "`defaultLanguage` is left out",
      props: { operation: CREATE, call: CALL },
      shows: ["curl", "$TOKEN", '"cus_4417"'],
      buttons: ["Copy the code"],
    },
    {
      id: "typescript",
      title: "TypeScript",
      meaning: "A call with `fetch`.",
      cause: "`defaultLanguage` is `typescript`",
      props: { operation: CREATE, call: CALL, defaultLanguage: "typescript" },
      shows: ["await fetch", "${token}"],
    },
    {
      id: "python",
      title: "Python",
      meaning: "A call with `requests`.",
      cause: "`defaultLanguage` is `python`",
      props: { operation: CREATE, call: CALL, defaultLanguage: "python" },
      shows: ["requests.post", "False"],
    },
    {
      id: "own",
      title: "Languages of your own",
      meaning: "Only the ones you name, in your order.",
      cause: "`languages` is set",
      props: {
        operation: CREATE,
        call: CALL,
        languages: ["go", "rust", "typescript"],
      },
      shows: ["http.NewRequest", 'Bearer " + token'],
      hides: ["cURL"],
    },
    {
      id: "query",
      title: "Without a body",
      meaning: "What is filled in goes into the address.",
      cause: "The endpoint takes a query",
      props: { operation: LIST, call: readDraft(LIST, startDraft(LIST)).call },
      shows: ["?status=paid&limit=2"],
    },
    {
      id: "secret",
      title: "A password",
      meaning: "A name stands in place of what was typed.",
      cause: "The document calls the field a password",
      props: { operation: SIGN_IN, call: SIGNING_IN },
      shows: ["$PASSWORD"],
      hides: ["correct horse"],
    },
  ],
  View,
  code: {
    imports: `import { CodeSamples } from "@/components/brick/code-samples";
import { readOperation } from "@/components/brick/core/api";
import { readDraft, startDraft } from "@/components/brick/core/api-draft";
${OPENAPI}`,
    data: { operation: MAKES.operation, call: MAKES.call },
    body: (props) => `return <CodeSamples ${props} />`,
  },
});
