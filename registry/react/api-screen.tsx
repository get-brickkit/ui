"use client";

import { useMemo, useState } from "react";
import { readEndpoints, readOperation } from "../core/api";
import {
  readDraft,
  startDraft,
  type ApiCall,
  type RequestDraft,
} from "../core/api-draft";
import { apiDocument, sendRequest } from "../core/api-example";
import { buildRequest } from "../core/api-request";
import type { ApiResponse } from "../core/api-response";
import {
  inputTypes,
  outputTypes,
  type NamedSchema,
  type TypeKind,
} from "../core/api-types";
import type { SampleLanguage } from "../core/api-samples";
import { apiScreenClass, BARE } from "../core/api-screen-styles";
import { errorMessage } from "../core/format";
import { cx } from "../core/styles";
import { CodeSamples } from "./code-samples";
import { CopyType } from "./copy-type";
import { EndpointList } from "./endpoint-list";
import { RequestForm } from "./request-form";
import { ResponseViewer } from "./response-viewer";

export type ApiScreenProps = {
  /** The language that the code shows first. Left out, it is the first in the list. */
  defaultLanguage?: SampleLanguage | undefined;
  /** The languages to choose from, in this order. Left out, it is all ten. */
  languages?: readonly SampleLanguage[] | undefined;
  /** The kind of type that is copied, until somebody chooses another. */
  defaultTypeKind?: TypeKind | undefined;
  /** Classes for the outer box, for its size or to take its frame away. */
  className?: string | undefined;
};

type Answer = {
  pending: boolean;
  response: ApiResponse | null;
  error: string | null;
};
const NO_ANSWER: Answer = { pending: false, response: null, error: null };

const groups = readEndpoints(apiDocument);
const FIRST = groups[0]?.endpoints[0]?.id ?? null;

/** Every endpoint of an API, with a form to call it and the answer beside it. */
export function ApiScreen({
  defaultLanguage,
  languages,
  defaultTypeKind = "typescript",
  className,
}: ApiScreenProps) {
  const [id, setId] = useState(FIRST);
  // Each endpoint keeps what was typed and what came back.
  const [drafts, setDrafts] = useState<Record<string, RequestDraft>>({});
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [marked, setMarked] = useState<string | null>(null);
  const [typeKind, setTypeKind] = useState(defaultTypeKind);

  const operation = useMemo(
    () => (id === null ? null : readOperation(apiDocument, id)),
    [id],
  );
  const start = useMemo(() => operation && startDraft(operation), [operation]);
  const draft = (id !== null && drafts[id]) || start;
  const answer = (id !== null && answers[id]) || NO_ANSWER;

  const send = (call: ApiCall) => {
    if (!operation || answer.pending) return;
    // The answer goes to the endpoint that was called, whatever is open by then.
    const put = (next: Partial<Answer>) =>
      setAnswers((all) => ({
        ...all,
        [operation.id]: { ...NO_ANSWER, ...next },
      }));
    put({ pending: true });
    sendRequest(buildRequest(operation, call)).then(
      (response) => put({ response }),
      (error: unknown) => put({ error: errorMessage(error) }),
    );
  };

  const copyType = (types: NamedSchema[]) => (
    <CopyType schema={types} kind={typeKind} onKindChange={setTypeKind} />
  );

  return (
    <div className={cx(apiScreenClass.root, className)}>
      <div className={apiScreenClass.grid}>
        <EndpointList
          groups={groups}
          selectedId={id}
          onSelect={setId}
          className={`${BARE} ${apiScreenClass.endpoints}`}
        />
        {/* The key starts another endpoint at the top. */}
        <div key={id} className={apiScreenClass.form}>
          {operation && draft ? (
            <RequestForm
              operation={operation}
              draft={draft}
              onDraftChange={(next) =>
                setDrafts((all) => ({ ...all, [operation.id]: next }))
              }
              onSend={send}
              sending={answer.pending}
              marked={marked}
              onMark={setMarked}
              actions={copyType(inputTypes(operation))}
              className={BARE}
            />
          ) : null}
        </div>
        <div className={apiScreenClass.answer}>
          {operation && draft ? (
            <CodeSamples
              operation={operation}
              call={readDraft(operation, draft).call}
              defaultLanguage={defaultLanguage}
              languages={languages}
              marked={marked}
              onMark={setMarked}
              className={`${BARE} ${apiScreenClass.code}`}
            />
          ) : null}
          <ResponseViewer
            {...answer}
            marked={marked}
            onMark={setMarked}
            actions={operation && copyType(outputTypes(operation))}
            className={`${BARE} ${apiScreenClass.response}`}
          />
        </div>
      </div>
    </div>
  );
}
