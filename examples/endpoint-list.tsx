import { useState } from "react";
import type { ApiGroup } from "../registry/core/api";
import { EndpointList } from "../registry/react/endpoint-list";
import { GROUPS, MAKES, OPENAPI } from "./api";
import { defineExample } from "./define";

type Props = {
  groups: ApiGroup[];
  first?: string;
  loading?: boolean;
  error?: string;
};

function View({ first, ...props }: Props) {
  const [selectedId, setSelectedId] = useState(first ?? null);
  return (
    <div className="max-w-80">
      <EndpointList
        {...props}
        selectedId={selectedId}
        onSelect={setSelectedId}
      />
    </div>
  );
}

export default defineExample<Props>({
  states: [
    {
      id: "open",
      title: "An endpoint is open",
      meaning: "The one that is open is marked.",
      cause: "`selectedId` is the id of an endpoint",
      props: { groups: GROUPS, first: "POST /orders" },
      shows: ["Orders", "POST", "/orders/{id}/refund", "Sessions"],
    },
    {
      id: "old",
      title: "Deprecated",
      meaning:
        "An endpoint that nobody should start to use has a line through it.",
      cause: "The document says that it is `deprecated`",
      props: {
        groups: [
          {
            title: "",
            endpoints: [
              {
                id: "GET /v1/orders",
                method: "GET",
                path: "/v1/orders",
                title: "List orders",
                deprecated: true,
              },
              {
                id: "GET /v2/orders",
                method: "GET",
                path: "/v2/orders",
                title: "List orders",
                deprecated: false,
              },
            ],
          },
        ],
      },
      shows: ["Other", "/v1/orders (deprecated)", "/v2/orders"],
    },
    {
      id: "empty",
      title: "No endpoints",
      meaning: "The document describes none.",
      cause: "`groups` is empty",
      props: { groups: [] },
      shows: ["No endpoints yet"],
    },
    {
      id: "loading",
      title: "Loading",
      meaning: "The document is not here yet.",
      cause: "`loading` is set",
      props: { groups: [], loading: true },
      shows: ["Loading the endpoints"],
    },
    {
      id: "error",
      title: "Failed to load",
      meaning: "The document could not be read.",
      cause: "`error` is set",
      props: { groups: [], error: "The server answered 500." },
      shows: ["Could not load the endpoints", "The server answered 500."],
    },
  ],
  View,
  code: {
    imports: `import { useState } from "react";
import { readEndpoints } from "@/components/brick/core/api";
import { EndpointList } from "@/components/brick/endpoint-list";
${OPENAPI}`,
    data: { groups: MAKES.groups },
    body: (props) => {
      const [attribute = "", first = "null"] =
        /first=(".*?")/.exec(props) ?? [];
      return `const [selectedId, setSelectedId] = useState<string | null>(${first});
return <EndpointList ${props.replace(attribute, "")} selectedId={selectedId} onSelect={setSelectedId} />`;
    },
  },
});
