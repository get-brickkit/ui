import { ApprovalCard } from "@/components/brick/approval-card";
import {
  pendingApprovals,
  type RunState,
} from "@/components/brick/core/run-state";

export function Approvals({ run }: { run: RunState }) {
  return pendingApprovals(run).map((call) => (
    <ApprovalCard
      key={call.callId}
      call={call}
      onDecide={async (decision, reason) => {
        const response = await fetch(`/api/approvals/${call.callId}`, {
          method: "POST",
          body: JSON.stringify({ decision, reason }),
        });
        if (!response.ok) throw new Error("The server did not take it.");
      }}
    />
  ));
}
