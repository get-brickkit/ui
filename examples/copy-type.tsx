import { readSchema, type ApiSchema } from "../registry/core/api";
import { apiDocument } from "../registry/core/api-example";
import {
  inputTypes,
  type NamedSchema,
  type TypeKind,
} from "../registry/core/api-types";
import { CopyType } from "../registry/react/copy-type";
import { operationOf, OPENAPI, TYPES } from "./api";
import { defineExample } from "./define";

type Props = {
  schema: ApiSchema | NamedSchema[] | null;
  name?: string;
  defaultKind?: TypeKind;
};

const ORDER = readSchema(apiDocument, { $ref: "#/components/schemas/Order" });

export default defineExample<Props>({
  states: [
    {
      id: "one",
      title: "One type",
      meaning: "The button copies the type under its name in the document.",
      cause: "`schema` is one schema",
      props: { schema: ORDER },
      shows: ["Copy type", "TypeScript"],
      buttons: ["Copy type Order"],
    },
    {
      id: "library",
      title: "For a library",
      meaning: "Nobody has to choose, because the kind is chosen already.",
      cause: "`defaultKind` is set",
      props: { schema: ORDER, name: "PaidOrder", defaultKind: "zod" },
      shows: ["Zod"],
      buttons: ["Copy type PaidOrder"],
    },
    {
      id: "several",
      title: "Several types",
      meaning: "Everything an endpoint takes is copied together.",
      cause: "`schema` is a list, which `inputTypes` makes",
      props: { schema: inputTypes(operationOf("POST /orders/{id}/refund")) },
      shows: ["Copy type"],
      buttons: ["Copy type RefundOrderBody and RefundOrderParams"],
    },
    {
      id: "none",
      title: "Nothing to copy",
      meaning: "Nothing is drawn, so there is no button that does nothing.",
      cause: "`schema` is null or an empty list",
      props: { schema: null },
      shows: [],
      hides: ["Copy type"],
    },
  ],
  View: (props) => (
    <div className="p-1">
      <CopyType {...props} />
    </div>
  ),
  code: {
    imports: `import { CopyType } from "@/components/brick/copy-type";
import { readOperation } from "@/components/brick/core/api";
import { readSchema } from "@/components/brick/core/api";
import { inputTypes } from "@/components/brick/core/api-types";
${OPENAPI}`,
    data: { schema: TYPES },
    body: (props) => `return <CopyType ${props} />`,
  },
});
