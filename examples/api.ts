import {
  readEndpoints,
  readOperation,
  type ApiGroup,
  type ApiOperation,
  type ApiSchema,
} from "../registry/core/api";
import {
  addToDraft,
  editDraft,
  readDraft,
  startDraft,
  writeByHand,
  type DraftPath,
} from "../registry/core/api-draft";
import { apiDocument } from "../registry/core/api-example";
import type { ApiResponse } from "../registry/core/api-response";
import type { NamedSchema } from "../registry/core/api-types";
import type { ExampleCode } from "./define";

/** The shop of the API explorer, for the examples of its parts. */
export const GROUPS: ApiGroup[] = readEndpoints(apiDocument);
export const operationOf = (id: string) => readOperation(apiDocument, id)!;

export const CREATE = operationOf("POST /orders");
export const DRAFT = startDraft(CREATE);
export const CALL = readDraft(CREATE, DRAFT).call;
export const SIGN_IN = operationOf("POST /sessions");

const quantity: DraftPath = ["body", "items", 0, "quantity"];
/** One field is wrong, and one that has to be there is missing. */
export const WRONG = editDraft(
  editDraft(DRAFT, quantity, "0"),
  ["body", "customerId"],
  "",
);
export const TWO_ITEMS = addToDraft(CREATE, DRAFT, ["body", "items"]);
export const BY_HAND = writeByHand(CREATE, DRAFT);

export const CREATED: ApiResponse = {
  status: 201,
  headers: [
    ["content-type", "application/json"],
    ["content-length", "190"],
    ["x-request-id", "req_58232"],
  ],
  body: '{"id":"ord_58214","status":"paid","customerId":"cus_4417","items":[{"sku":"PLT-024","quantity":2,"price":1800}],"currency":"EUR","total":3600,"express":false,"createdAt":"2026-12-23T12:04Z"}',
  durationMs: 259,
  timing: { connect: 41, wait: 212, receive: 6 },
};

// What the samples say in place of a whole document

export const OPENAPI = `import openapi from "./openapi.json";`;
export const MAKES = {
  groups: {
    make: (groups: ApiGroup[]) =>
      groups === GROUPS
        ? "readEndpoints(openapi)"
        : groups.length === 0
          ? "readEndpoints({})"
          : JSON.stringify(groups),
  },
  operation: {
    make: ({ id }: ApiOperation) => `readOperation(openapi, "${id}")!`,
  },
  call: { make: () => "readDraft(operation, startDraft(operation)).call" },
  schema: {
    make: ({ name }: ApiSchema) =>
      `readSchema(openapi, { $ref: "#/components/schemas/${name}" })`,
  },
} satisfies ExampleCode["data"];

export const TYPES = {
  make: (schema: ApiSchema | NamedSchema[]) =>
    "type" in schema
      ? MAKES.schema.make(schema)
      : `inputTypes(readOperation(openapi, "POST /orders/{id}/refund")!)`,
};
