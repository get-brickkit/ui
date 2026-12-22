import type { RunState } from "@/components/brick/core/run-state";
import { ToolCall } from "@/components/brick/tool-call";

export function ToolCalls({ run }: { run: RunState }) {
  return (
    <div className="flex flex-col gap-2">
      {run.items.map((item) =>
        item.kind === "tool" ? (
          <ToolCall key={item.callId} call={item} />
        ) : null,
      )}
    </div>
  );
}
