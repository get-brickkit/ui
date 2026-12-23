import { useState } from "react";
import { startDraft } from "~registry/core/api-draft";
import { RequestForm } from "~registry/react/request-form";
import { operationOf } from "../../../examples/api";

const OPERATION = operationOf("POST /sessions");

export default function FormBox() {
  const [draft, setDraft] = useState(() => startDraft(OPERATION));
  return (
    <RequestForm
      operation={OPERATION}
      draft={draft}
      onDraftChange={setDraft}
      onSend={() => {}}
    />
  );
}
