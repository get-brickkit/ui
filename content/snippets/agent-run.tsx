import type { SubscribeToRun } from "@/components/brick/core/run-controller";
import { useAgentRun } from "@/components/brick/use-agent-run";

export function RunText({
  runId,
  subscribe,
}: {
  runId: string;
  subscribe: SubscribeToRun;
}) {
  const { run, connection } = useAgentRun({ runId, subscribe });
  return (
    <div aria-busy={connection.status !== "closed"}>
      {run.items.map((item) =>
        item.kind === "message" ? (
          <p key={item.messageId}>{item.text}</p>
        ) : null,
      )}
    </div>
  );
}
