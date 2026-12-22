import { defineExample } from "./define";
import type { Submission } from "../registry/core/approval";
import type { ToolCall } from "../registry/core/run-state";
import { ApprovalCard } from "../registry/react/approval-card";
import { answered, asked, callAfter, seconds } from "./fixtures";

const mine = { decision: "approved", reason: "" } as const;
const pending = { call: callAfter(asked), now: seconds(20) };

type Props = {
  call: ToolCall;
  submission?: Submission;
  watched?: boolean;
  now: number;
};

export default defineExample<Props>({
  states: [
    {
      id: "pending",
      title: "Pending",
      meaning: "Somebody has to decide.",
      cause: "`approval.requested`",
      props: pending,
      shows: ["Needs approval", "High risk", "Expires in 1:43", "checkout"],
      buttons: ["Approve", "Deny"],
    },
    {
      id: "submitting",
      title: "Sending",
      meaning: "Your answer is on its way. More clicks do nothing.",
      cause: "You press Approve or Deny",
      props: { ...pending, submission: { status: "submitting", ...mine } },
      shows: ["Needs approval", "Sending your approval."],
      hides: ["Approved"],
      busy: ["Approve", "Deny"],
    },
    {
      id: "sent",
      title: "Sent",
      meaning:
        "Your server took the answer, and the run has not confirmed it yet.",
      cause: "The promise from `sendDecision` resolves",
      props: { ...pending, submission: { status: "sent", ...mine } },
      shows: ["Needs approval", "Waiting for the run to confirm it."],
      hides: ["Approved"],
      busy: ["Approve", "Deny"],
    },
    {
      id: "failed",
      title: "Not sent",
      meaning: "The answer did not reach your server. It can be sent again.",
      cause: "The promise from `sendDecision` rejects",
      props: {
        ...pending,
        submission: {
          status: "failed",
          ...mine,
          error: "The network is down.",
        },
      },
      shows: ["Your answer was not sent. The network is down."],
      buttons: ["Send approval again", "Deny"],
    },
    {
      id: "late",
      title: "Past the limit",
      meaning:
        "The countdown is over here. The buttons stay, because the server's clock decides.",
      cause: "`expiresAt` passes with no event",
      props: { ...pending, now: seconds(130) },
      shows: ["The time limit has passed.", "The server decides"],
      buttons: ["Approve", "Deny"],
    },
    {
      id: "approved",
      title: "Approved",
      meaning: "The run has the approval and goes on.",
      cause: "`approval.resolved` with `approved`",
      props: {
        call: callAfter(answered("approved", { decidedBy: "Dana" })),
        now: seconds(20),
      },
      shows: ["Approved", "Approved by Dana."],
      hides: ["Approve", "Deny", "Expires"],
    },
    {
      id: "elsewhere",
      title: "Decided elsewhere",
      meaning: "Somebody else answered while the card was open here.",
      cause: "`approval.resolved` with no answer from this page",
      props: {
        call: callAfter(answered("approved", { decidedBy: "Dana" })),
        watched: true,
        now: seconds(20),
      },
      shows: ["Dana approved this while you were looking."],
    },
    {
      id: "crossed",
      title: "Answers crossed",
      meaning: "You answered, but somebody else's answer arrived first.",
      cause: "`approval.resolved` with the other decision",
      props: {
        call: callAfter(answered("denied", { decidedBy: "Dana" })),
        watched: true,
        submission: { status: "sent", ...mine },
        now: seconds(20),
      },
      shows: ["Denied", "Dana denied this before your answer arrived."],
    },
    {
      id: "denied",
      title: "Denied",
      meaning: "The call does not run.",
      cause: "`approval.resolved` with `denied`",
      props: {
        call: callAfter(
          answered("denied", { decidedBy: "Sam", reason: "Wait for the fix." }),
        ),
        now: seconds(20),
      },
      shows: ["Denied", "Denied by Sam.", "Reason: Wait for the fix."],
    },
    {
      id: "expired",
      title: "Expired",
      meaning: "Nobody decided in time, so the call does not run.",
      cause: "`approval.expired`",
      props: {
        call: callAfter([
          ...asked,
          [123, { type: "approval.expired", callId: "call_7" }],
        ]),
        now: seconds(130),
      },
      shows: ["Expired", "Nobody decided in time"],
      hides: ["Approve", "Deny"],
    },
    {
      id: "stopped",
      title: "Run ended",
      meaning: "The run ended while the call was waiting.",
      cause: "`run.finished`, `run.failed` or `run.cancelled`",
      props: {
        call: callAfter([...asked, [30, { type: "run.cancelled" }]]),
        now: seconds(40),
      },
      shows: ["Not needed", "The run ended before anyone decided."],
    },
  ],
  View: (props) => <ApprovalCard {...props} onDecide={() => {}} />,
  code: {
    imports: 'import { ApprovalCard } from "@/components/brick/approval-card";',
    data: {
      call: ["ToolCall", "core/run-state"],
      submission: ["Submission", "core/approval"],
    },
    body: (props) =>
      `return <ApprovalCard ${props} onDecide={(decision) => console.log(decision)} />`,
  },
});
