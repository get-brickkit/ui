import { AgentRunScreen } from "@/components/brick/agent-run-screen";
import { EvalTable } from "@/components/brick/eval-table";
import { McpInspector } from "@/components/brick/mcp-inspector";
import { useAgentRun } from "@/components/brick/use-agent-run";

export default function App() {
  const agent = useAgentRun({ runId: "run_1", subscribe: () => () => {} });
  return (
    <main>
      <AgentRunScreen
        run={agent.run}
        connection={agent.connection}
        submissions={agent.submissions}
        onDecide={agent.decide}
        onReconnect={agent.reconnect}
      />
      <EvalTable cases={[]} columns={[]} results={[]} />
      <McpInspector servers={[]} onCall={async () => ({})} />
    </main>
  );
}
