import { useState } from "react";
import { CodeSamples } from "~registry/react/code-samples";
import { CALL, CREATE } from "../../../examples/api";
import { BARE } from "../bare";

export default function CodeBox() {
  const [marked, setMarked] = useState<string | null>(null);
  return (
    <CodeSamples
      operation={CREATE}
      call={CALL}
      defaultLanguage="typescript"
      marked={marked}
      onMark={setMarked}
      className={BARE}
    />
  );
}
