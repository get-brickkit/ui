import type { CSSProperties } from "react";
import { AgentRunScreen } from "@/components/brick/agent-run-screen";
import type { RunState } from "@/components/brick/core/run-state";

export function TallRun({ run }: { run: RunState }) {
  return (
    <div style={{ "--brick-run-height": "70vh" } as CSSProperties}>
      <AgentRunScreen run={run} />
    </div>
  );
}
