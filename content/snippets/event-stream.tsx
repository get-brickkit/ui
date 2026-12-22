import { AgentRunScreen } from "@/components/brick/agent-run-screen";
import type { SubscribeToRun } from "@/components/brick/core/run-controller";
import { parseRunEvent } from "@/components/brick/core/run-events";
import { useAgentRun } from "@/components/brick/use-agent-run";

const subscribe: SubscribeToRun = ({
  runId,
  afterSeq,
  onEvent,
  onError,
  onOpen,
}) => {
  const source = new EventSource(`/api/runs/${runId}/events?after=${afterSeq}`);
  source.onopen = onOpen;
  source.onmessage = ({ data }: MessageEvent<string>) => {
    try {
      onEvent(parseRunEvent(JSON.parse(data)));
    } catch (error) {
      onError(error);
    }
  };
  source.onerror = () => onError(new Error("The stream broke off."));
  // Called after an error too, so EventSource never connects by itself.
  return () => source.close();
};

export function Run({ runId }: { runId: string }) {
  const { run, connection, reconnect } = useAgentRun({ runId, subscribe });
  return (
    <AgentRunScreen run={run} connection={connection} onReconnect={reconnect} />
  );
}
