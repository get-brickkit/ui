import { Schema } from "effect";
import type * as Api from "../core/api";
import type * as Draft from "../core/api-draft";
import type * as Response from "../core/api-response";

/*
 * The data of the API items as Schemas, for the props of your own components.
 * The types are those of `core/api.ts`, `core/api-draft.ts` and
 * `core/api-response.ts`.
 */

/** Data that the functions in `core` make, so it is only recognised here. */
const made = <T extends object>(...fields: Array<keyof T & string>) =>
  Schema.declare(
    (value: unknown): value is T =>
      typeof value === "object" &&
      value !== null &&
      fields.every((field) => field in value),
  );

export const ApiGroup: Schema.Codec<Api.ApiGroup> = Schema.Struct({
  title: Schema.String,
  endpoints: Schema.mutable(
    Schema.Array(
      Schema.Struct({
        id: Schema.String,
        method: Schema.String,
        path: Schema.String,
        title: Schema.String,
        deprecated: Schema.Boolean,
      }),
    ),
  ),
});
/** `readOperation` makes it from an OpenAPI document. */
export const ApiOperation: Schema.Codec<Api.ApiOperation> =
  made<Api.ApiOperation>("id", "parameters", "body");
/** `readSchema` makes it from an OpenAPI document. */
export const ApiSchema: Schema.Codec<Api.ApiSchema> =
  made<Api.ApiSchema>("type");
/** `startDraft` makes the first one. */
export const RequestDraft: Schema.Codec<Draft.RequestDraft> =
  made<Draft.RequestDraft>("path", "query", "json");
/** `readDraft` makes it from a draft. */
export const ApiCall: Schema.Codec<Draft.ApiCall> = made<Draft.ApiCall>(
  "path",
  "query",
);
export const DraftPath: Schema.Codec<Draft.DraftPath> = Schema.Array(
  Schema.Union([Schema.String, Schema.Number]),
);

export const ApiResponse: Schema.Codec<Response.ApiResponse> = Schema.Struct({
  status: Schema.Number,
  headers: Schema.optionalKey(
    Schema.Array(Schema.Tuple([Schema.String, Schema.String])),
  ),
  body: Schema.String,
  size: Schema.optionalKey(Schema.Number),
  durationMs: Schema.Number,
  timing: Schema.optionalKey(
    Schema.Struct({
      connect: Schema.Number,
      wait: Schema.Number,
      receive: Schema.Number,
    }),
  ),
});
export const SampleLanguage = Schema.Literals([
  "curl",
  "typescript",
  "python",
  "go",
  "ruby",
  "php",
  "java",
  "csharp",
  "rust",
  "swift",
]);
