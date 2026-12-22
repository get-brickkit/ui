import type { ComponentType } from "react";
import { connectionView } from "../registry/core/run-controller";
import { AgentRunScreen } from "../registry/react/agent-run-screen";
import { ApprovalCard } from "../registry/react/approval-card";
import { EvalTable } from "../registry/react/eval-table";
import { McpInspector } from "../registry/react/mcp-inspector";
import { RunTimeline } from "../registry/react/run-timeline";
import { Status } from "../registry/react/status";
import { ToolCall } from "../registry/react/tool-call";
import type { AgentRunState, StatefulItem, StateProps } from "./states";

const nothing = () => {};

/** Draws an item in one of its states. */
export const STATE_VIEWS: {
  [Name in StatefulItem]: ComponentType<{ state: StateProps<Name> }>;
} = {
  "approval-card": ({ state }) => (
    <ApprovalCard {...state} onDecide={nothing} />
  ),
  "tool-call": ({ state }) => <ToolCall {...state} />,
  "run-timeline": ({ state }) => <RunTimeline {...state} />,
  "agent-run-screen": ({ state }) => (
    <AgentRunScreen {...state} onDecide={nothing} onReconnect={nothing} />
  ),
  "eval-table": ({ state }) => <EvalTable {...state} />,
  "mcp-inspector": ({ state }) => (
    <McpInspector
      {...state}
      onCall={async () => ({ content: [{ type: "text", text: "Done." }] })}
      onConnect={nothing}
      onAuthorize={nothing}
    />
  ),
  "agent-run": ConnectionLine,
};

/** The connection in one line, made from what `useAgentRun` returns. */
function ConnectionLine({
  state: { connection, run },
}: {
  state: AgentRunState;
}) {
  const view = connectionView(connection, run);
  return (
    <div className="flex flex-col gap-1 text-sm">
      <Status tone={view.tone} mark={view.mark} label={view.label} />
      <p className="text-muted-foreground">
        {view.message ?? `${run.lastSeq} events applied.`}
      </p>
    </div>
  );
}
