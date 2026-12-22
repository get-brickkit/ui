import { ApprovalCard } from "@/components/brick/approval-card";
import type { ToolCall } from "@/components/brick/core/run-state";

const call: ToolCall = {
  kind: "tool",
  callId: "call_1",
  name: "deploys.create",
  title: "Deploy to production",
  messageId: null,
  parentCallId: null,
  startedAt: 0,
  status: {
    type: "awaiting-approval",
    input: { service: "checkout", version: "8c1d2e0" },
    approval: {
      requestedAt: 0,
      summary: "Replaces the running version on all 12 instances.",
      risk: "high",
      expiresAt: null,
    },
  },
};

export function ApproveDeploy() {
  return (
    <ApprovalCard
      call={call}
      onDecide={async (decision, reason) => {
        const response = await fetch("/api/approvals/call_1", {
          method: "POST",
          body: JSON.stringify({ decision, reason }),
        });
        if (!response.ok) throw new Error("The server did not take it.");
      }}
    />
  );
}
