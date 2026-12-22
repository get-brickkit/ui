import { AgentRunScreen } from "@/components/brick/agent-run-screen";
import type { SubscribeToRun } from "@/components/brick/core/run-controller";
import { useAgentRun } from "@/components/brick/use-agent-run";

export function RunPage({
  runId,
  subscribe,
}: {
  runId: string;
  subscribe: SubscribeToRun;
}) {
  const agent = useAgentRun({
    runId,
    subscribe,
    sendDecision: async ({ callId, decision, reason }) => {
      const response = await fetch(`/api/runs/${runId}/decisions`, {
        method: "POST",
        body: JSON.stringify({ callId, decision, reason }),
      });
      if (!response.ok) throw new Error("The server did not take it.");
    },
  });
  return (
    <AgentRunScreen
      run={agent.run}
      connection={agent.connection}
      submissions={agent.submissions}
      onDecide={agent.decide}
      onReconnect={agent.reconnect}
    />
  );
}
