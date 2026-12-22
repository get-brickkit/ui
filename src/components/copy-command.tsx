import { useEffect, useState } from "react";

const RESULT = { idle: "Copy", copied: "Copied", failed: "Not copied" };

/** A shell command that is copied when it is pressed. */
export function CopyCommand({ command }: { command: string }) {
  const [result, setResult] = useState<keyof typeof RESULT>("idle");
  useEffect(() => {
    if (result === "idle") return;
    const timer = setTimeout(() => setResult("idle"), 1500);
    return () => clearTimeout(timer);
  }, [result]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setResult("copied");
    } catch {
      setResult("failed");
    }
  };
  return (
    <>
      <button type="button" className="command" onClick={() => void copy()}>
        <code>{command}</code>
        <span>{RESULT[result]}</span>
      </button>
      <span role="status" className="sr-only">
        {result === "idle" ? null : RESULT[result]}
      </span>
    </>
  );
}
