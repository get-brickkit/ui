import { useState } from "react";
import type { ApiResponse } from "../registry/core/api-response";
import { ResponseViewer } from "../registry/react/response-viewer";
import { CREATED } from "./api";
import { defineExample } from "./define";

type Props = {
  response: ApiResponse | null;
  pending?: boolean;
  error?: string;
};

function View(props: Props) {
  const [marked, setMarked] = useState<string | null>(null);
  return (
    <div className="max-w-2xl">
      <ResponseViewer {...props} marked={marked} onMark={setMarked} />
    </div>
  );
}

export default defineExample<Props>({
  states: [
    {
      id: "answer",
      title: "An answer",
      meaning: "The status, the time it took and the body as a tree.",
      cause: "`response` is what came back",
      props: { response: CREATED },
      shows: [
        "201",
        "Created",
        "259ms",
        "190 B",
        "Waiting 212ms",
        "customerId",
      ],
      buttons: ["Copy the body"],
    },
    {
      id: "none",
      title: "Nothing yet",
      meaning: "Nobody has sent the request.",
      cause: "`response` is null",
      props: { response: null },
      shows: ["Send the request to see the answer"],
    },
    {
      id: "pending",
      title: "Waiting",
      meaning: "The request is on its way.",
      cause: "`pending` is set",
      props: { response: null, pending: true },
      shows: ["Waiting for the server"],
    },
    {
      id: "refused",
      title: "The server says no",
      meaning: "An answer like any other, with the reason in it.",
      cause: "`status` is 400 or higher",
      props: {
        response: {
          status: 409,
          body: '{"error":"already_shipped","message":"This order left the warehouse on 22 December."}',
          durationMs: 47,
        },
      },
      shows: ["409", "Conflict", "already_shipped"],
      hides: ["Connect"],
    },
    {
      id: "unreachable",
      title: "No answer",
      meaning: "The server could not be reached, so there is no status.",
      cause: "`error` is set",
      props: { response: null, error: "The connection was refused." },
      shows: ["Could not reach the server", "The connection was refused."],
    },
    {
      id: "text",
      title: "Not JSON",
      meaning: "Anything else is shown as the text it is.",
      cause: "The body cannot be read as JSON",
      props: {
        response: {
          status: 502,
          headers: [["content-type", "text/html"]],
          body: "<html>\n  <h1>502 Bad Gateway</h1>\n</html>",
          durationMs: 1204,
        },
      },
      shows: ["502", "<h1>502 Bad Gateway</h1>", "1.20s"],
    },
    {
      id: "empty",
      title: "No body",
      meaning: "The status is all there is.",
      cause: "`body` is an empty text",
      props: { response: { status: 204, body: "", durationMs: 31 } },
      shows: ["204", "This answer has no body."],
    },
  ],
  View,
  code: {
    imports: `import { ResponseViewer } from "@/components/brick/response-viewer";`,
    data: { response: ["ApiResponse", "core/api-response"] },
    body: (props) => `return <ResponseViewer ${props} />`,
  },
});
