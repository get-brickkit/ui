import { Effect, Schema } from "effect";
import { Command, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  readEndpoints,
  readOperation,
  type ApiOperation as Operation,
} from "../core/api";
import {
  readDraft,
  startDraft,
  type RequestDraft as Draft,
} from "../core/api-draft";
import { apiDocument, sendRequest } from "../core/api-example";
import { buildRequest } from "../core/api-request";
import { inputTypes, outputTypes, type NamedSchema } from "../core/api-types";
import { apiScreenClass, BARE } from "../core/api-screen-styles";
import { errorMessage } from "../core/format";
import {
  ApiCall,
  ApiOperation,
  ApiResponse,
  RequestDraft,
  SampleLanguage,
} from "./api-schema";
import { CodeSamples } from "./code-samples";
import { CopyType, TypeKind } from "./copy-type";
import { EndpointList } from "./endpoint-list";
import { RequestForm } from "./request-form";
import { ResponseViewer } from "./response-viewer";

export const ApiScreenProps = Schema.Struct({
  /** The language that the code shows first. Left out, it is the first in the list. */
  defaultLanguage: Schema.optional(SampleLanguage),
  /** The languages to choose from, in this order. Left out, it is all ten. */
  languages: Schema.optional(Schema.Array(SampleLanguage)),
  /** The kind of type that is copied, until somebody chooses another. Left out, it is `typescript`. */
  defaultTypeKind: Schema.optional(TypeKind),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});

const Answer = Schema.Struct({
  pending: Schema.Boolean,
  response: Schema.NullOr(ApiResponse),
  error: Schema.NullOr(Schema.String),
});
const NO_ANSWER = { pending: false, response: null, error: null };

const ApiScreenMessage = UiSchema.TaggedEnum({
  ChoseEndpoint: { id: Schema.String },
  ChangedDraft: { id: Schema.String, draft: RequestDraft },
  SentRequest: { operation: ApiOperation, call: ApiCall },
  /** The answer goes to the endpoint that was called, whatever is open by then. */
  SettledRequest: { id: Schema.String, answer: Answer },
  MarkedField: { field: Schema.NullOr(Schema.String) },
  PickedKind: { kind: TypeKind },
});

const SendRequest = Command.make(
  "SendRequest",
  { args: { operation: ApiOperation, call: ApiCall } },
  ({ operation, call }) =>
    Effect.tryPromise({
      try: () => sendRequest(buildRequest(operation, call)),
      catch: errorMessage,
    }).pipe(
      Effect.match({
        onSuccess: (response) => ({ ...NO_ANSWER, response }),
        onFailure: (error) => ({ ...NO_ANSWER, error }),
      }),
      Effect.map((answer) =>
        ApiScreenMessage.SettledRequest({ id: operation.id, answer }),
      ),
    ),
);

const groups = readEndpoints(apiDocument);
const FIRST = groups[0]?.endpoints[0]?.id ?? null;

/** An endpoint and its first draft, read once from the document. */
const opened = new Map<string, { operation: Operation; start: Draft } | null>();
function open(id: string) {
  if (!opened.has(id)) {
    const operation = readOperation(apiDocument, id);
    opened.set(id, operation && { operation, start: startDraft(operation) });
  }
  return opened.get(id)!;
}

/** Every endpoint of an API, with a form to call it and the answer beside it. */
export const ApiScreen = Html.component({
  name: "ApiScreen",
  props: ApiScreenProps,
  model: Schema.Struct({
    id: Schema.NullOr(Schema.String),
    // Each endpoint keeps what was typed and what came back.
    drafts: Schema.Record(Schema.String, RequestDraft),
    answers: Schema.Record(Schema.String, Answer),
    marked: Schema.NullOr(Schema.String),
    typeKind: TypeKind,
  }),
  message: ApiScreenMessage,
}).make({
  init: ($) => ({
    id: FIRST,
    drafts: {},
    answers: {},
    marked: null,
    typeKind: $.props.defaultTypeKind ?? "typescript",
  }),
  update: {
    ChoseEndpoint: ($, { id }) => $.evolve({ id }),
    ChangedDraft: ($, { id, draft }) =>
      $.set({ ...$.model, drafts: { ...$.model.drafts, [id]: draft } }),
    SentRequest: ($, { operation, call }) => {
      const { id } = operation;
      const { answers } = $.model;
      if (answers[id]?.pending) return $.model;
      return $.set({
        ...$.model,
        answers: { ...answers, [id]: { ...NO_ANSWER, pending: true } },
      }).run(SendRequest.make({ operation, call }));
    },
    SettledRequest: ($, { id, answer }) =>
      $.set({ ...$.model, answers: { ...$.model.answers, [id]: answer } }),
    MarkedField: ($, { field }) => $.evolve({ marked: field }),
    PickedKind: ($, { kind }) => $.evolve({ typeKind: kind }),
  },
  view: (h, { id, drafts, answers, marked, typeKind }) => {
    const endpoint = id === null ? null : open(id);
    const operation = endpoint?.operation;
    const draft = (id !== null && drafts[id]) || endpoint?.start;
    const answer = (id !== null && answers[id]) || NO_ANSWER;
    const mark = ({ field }: { field: string | null }) =>
      ApiScreenMessage.MarkedField({ field });
    const copyType = (types: NamedSchema[]) =>
      CopyType(h, {
        props: { schema: types, kind: typeKind },
        onEmit: {
          RequestedKind: ({ kind }) => ApiScreenMessage.PickedKind({ kind }),
        },
      });

    return h.div.class(apiScreenClass.root, h.props.className).children(
      h.div.class(apiScreenClass.grid).children(
        EndpointList(h, {
          props: {
            groups,
            selectedId: id,
            className: `${BARE} ${apiScreenClass.endpoints}`,
          },
          onEmit: {
            RequestedSelection: (event) =>
              ApiScreenMessage.ChoseEndpoint({ id: event.id }),
            RequestedRetry: () => undefined,
          },
        }),
        h.div
          // The key starts another endpoint at the top.
          .key(`form ${id}`)
          .class(apiScreenClass.form)
          .children(
            operation && draft
              ? RequestForm(h, {
                  key: operation.id,
                  props: {
                    operation,
                    draft,
                    sending: answer.pending,
                    marked,
                    className: BARE,
                  },
                  onEmit: {
                    RequestedDraft: (event) =>
                      ApiScreenMessage.ChangedDraft({
                        id: operation.id,
                        draft: event.draft,
                      }),
                    RequestedSend: ({ call }) =>
                      ApiScreenMessage.SentRequest({ operation, call }),
                    RequestedMark: mark,
                  },
                  slots: { actions: [copyType(inputTypes(operation))] },
                })
              : null,
          ),
        h.div
          .key("answer")
          .class(apiScreenClass.answer)
          .children(
            operation && draft
              ? CodeSamples(h, {
                  props: {
                    operation,
                    call: readDraft(operation, draft).call,
                    defaultLanguage: h.props.defaultLanguage,
                    languages: h.props.languages,
                    marked,
                    className: `${BARE} ${apiScreenClass.code}`,
                  },
                  onEmit: { RequestedMark: mark },
                })
              : null,
            ResponseViewer(h, {
              props: {
                ...answer,
                marked,
                className: `${BARE} ${apiScreenClass.response}`,
              },
              onEmit: { RequestedMark: mark, RequestedRetry: () => undefined },
              slots: {
                actions: operation ? [copyType(outputTypes(operation))] : [],
              },
            }),
          ),
      ),
    );
  },
});
