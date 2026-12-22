import { useEffect, useState } from "react";
import { AgentRunScreen } from "@/components/brick/agent-run-screen";
import type { SubscribeToRun } from "@/components/brick/core/run-controller";
import type { RunState } from "@/components/brick/core/run-state";
import { useAgentRun } from "@/components/brick/use-agent-run";

const keyOf = (runId: string) => `run ${runId}`;

function readStored(runId: string): RunState | undefined {
  try {
    const stored = sessionStorage.getItem(keyOf(runId));
    return stored ? (JSON.parse(stored) as RunState) : undefined;
  } catch {
    return undefined;
  }
}

/** Render it in the browser only, or read the state in an effect. */
export function StoredRun(props: { runId: string; subscribe: SubscribeToRun }) {
  const [initialState] = useState(() => readStored(props.runId));
  const { run, connection } = useAgentRun({
    ...props,
    ...(initialState ? { initialState } : {}),
  });

  useEffect(() => {
    const store = () => {
      try {
        sessionStorage.setItem(keyOf(run.runId), JSON.stringify(run));
      } catch {
        // It is full or switched off. The next page asks for every event.
      }
    };
    window.addEventListener("pagehide", store);
    return () => window.removeEventListener("pagehide", store);
  }, [run]);

  return <AgentRunScreen run={run} connection={connection} />;
}
