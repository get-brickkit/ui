import { readSchema, type ApiSchema } from "../registry/core/api";
import { apiDocument } from "../registry/core/api-example";
import { SchemaViewer } from "../registry/react/schema-viewer";
import { MAKES, OPENAPI } from "./api";
import { defineExample } from "./define";

type Props = {
  schema: ApiSchema | null;
  title?: string;
  loading?: boolean;
  error?: string;
};

const schemaOf = (name: string) =>
  readSchema(apiDocument, { $ref: `#/components/schemas/${name}` });

export default defineExample<Props>({
  states: [
    {
      id: "object",
      title: "An object",
      meaning:
        "Each field with its type and what it is for. One that has fields of its own opens and closes.",
      cause: "`schema` is an object",
      props: { schema: schemaOf("Order") },
      shows: [
        "Order",
        "required",
        "matches ^ord_\\d+$",
        "contains itself, so it stops here",
        "either",
        "BankTransfer",
      ],
    },
    {
      id: "value",
      title: "One value",
      meaning: "A schema without fields is a single row.",
      cause: "`schema` is a text, a number or a list of them",
      props: { schema: schemaOf("OrderStatus") },
      shows: ["OrderStatus", "paid, shipped, refunded"],
    },
    {
      id: "none",
      title: "Not described",
      meaning: "The document says nothing about this value.",
      cause: "`schema` is null",
      props: { schema: null, title: "Answer" },
      shows: ["Answer", "No schema"],
    },
    {
      id: "loading",
      title: "Loading",
      meaning: "The document is not here yet.",
      cause: "`loading` is set",
      props: { schema: null, title: "Order", loading: true },
      shows: ["Loading the schema"],
    },
    {
      id: "error",
      title: "Failed to load",
      meaning: "The document could not be read.",
      cause: "`error` is set",
      props: {
        schema: null,
        title: "Order",
        error: "The server answered 500.",
      },
      shows: ["Could not load the schema"],
    },
  ],
  View: (props) => (
    <div className="max-w-2xl">
      <SchemaViewer {...props} />
    </div>
  ),
  code: {
    imports: (props) =>
      `${
        props.includes("schema={schema}")
          ? `import { readSchema } from "@/components/brick/core/api";\n${OPENAPI}\n`
          : ""
      }import { SchemaViewer } from "@/components/brick/schema-viewer";`,
    data: { schema: MAKES.schema },
    body: (props) => `return <SchemaViewer ${props} />`,
  },
});
