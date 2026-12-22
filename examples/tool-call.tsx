import { defineExample } from "./define";
import type { ToolCall as Call } from "../registry/core/run-state";
import { ToolCall } from "../registry/react/tool-call";
import {
  answered,
  asked,
  attempt,
  broke,
  callAfter,
  ready,
  seconds,
  started,
  worked,
  type Timed,
} from "./fixtures";

type Props = {
  call: Call | null;
  loading?: boolean;
  defaultOpen?: boolean;
  now?: number;
};
const LOG_LINES = Array.from(
  { length: 1500 },
  (_, line) =>
    `14:02:${String(line % 60).padStart(2, "0")} error checkout "PAYMENT_REGION is not set" request=${(line * 7919).toString(16)}`,
).join("\n");

const open = (events: Timed[], now: number): Props => ({
  call: callAfter(events),
  defaultOpen: true,
  now: seconds(now),
});

export default defineExample<Props>({
  states: [
    {
      id: "running",
      title: "Running",
      meaning: "An attempt is under way.",
      cause: "`tool.attempt.started`",
      props: open([...ready, attempt(4, 1)], 9),
      shows: ["Running", "8.0s", "Attempt 1 is running"],
    },
    {
      id: "writing",
      title: "Writing arguments",
      meaning:
        "The model is still writing the JSON. What is there can be read.",
      cause: "`tool.input.delta`",
      props: open(started, 3),
      shows: ["Writing arguments", "checkout", "produ"],
    },
    {
      id: "queued",
      title: "Queued",
      meaning: "The arguments are complete and nothing has started.",
      cause: "`tool.input.completed`",
      props: open(ready, 4),
      shows: ["Queued", "8c1d2e0"],
    },
    {
      id: "needs-approval",
      title: "Needs approval",
      meaning: "The call waits for a person.",
      cause: "`approval.requested`",
      props: open(asked, 9),
      shows: ["Needs approval", "High risk"],
    },
    {
      id: "approved",
      title: "Approved",
      meaning: "Approved, and about to start.",
      cause: "`approval.resolved` with `approved`",
      props: open(answered("approved", { decidedBy: "Dana" }), 11),
      shows: ["Approved, starting", "Approved by Dana."],
    },
    {
      id: "retrying",
      title: "Waiting to retry",
      meaning: "The last attempt failed. The next one has a time.",
      cause: "`tool.attempt.failed` with `retryAt`",
      props: open([...ready, attempt(4, 1), broke(7, 1, 12)], 8),
      shows: [
        "Retrying in 0:04",
        "Attempt 1 failed",
        "503 Service Unavailable",
      ],
    },
    {
      id: "done",
      title: "Done after a retry",
      meaning: "The call has its output. Failed attempts stay in the list.",
      cause: "`tool.attempt.succeeded`",
      props: open(
        [
          ...ready,
          attempt(4, 1),
          broke(7, 1, 10),
          attempt(10, 2),
          worked(12, 2),
        ],
        60,
      ),
      shows: ["Done on attempt 2", "Attempt 2 succeeded", '"replaced": 12'],
    },
    {
      id: "large",
      title: "Large output",
      meaning: "Long output is put in the page a piece at a time.",
      cause: "`tool.attempt.succeeded` with a lot of text",
      props: open(
        [
          ...ready,
          attempt(4, 1),
          [
            6,
            {
              type: "tool.attempt.succeeded",
              callId: "call_7",
              attempt: 1,
              output: LOG_LINES,
            },
          ],
        ],
        60,
      ),
      shows: ["more characters"],
      buttons: ["Show more"],
    },
    {
      id: "failed",
      title: "Failed",
      meaning: "The last attempt failed and there is no other.",
      cause: "`tool.attempt.failed` without `retryAt`",
      props: open(
        [
          ...ready,
          attempt(4, 1),
          broke(7, 1, 10),
          attempt(10, 2),
          broke(13, 2),
        ],
        60,
      ),
      shows: ["Failed after 2 attempts"],
    },
    {
      id: "denied",
      title: "Denied",
      meaning: "A person said no, so it never ran.",
      cause: "`approval.resolved` with `denied`",
      props: open(answered("denied", { decidedBy: "Sam" }), 20),
      shows: ["Denied", "Denied by Sam."],
    },
    {
      id: "expired",
      title: "Approval expired",
      meaning: "Nobody decided in time, so it never ran.",
      cause: "`approval.expired`",
      props: open(
        [...asked, [123, { type: "approval.expired", callId: "call_7" }]],
        130,
      ),
      shows: ["Approval expired"],
    },
    {
      id: "stopped",
      title: "Stopped",
      meaning: "The run ended while the call was open.",
      cause: "`run.finished`, `run.failed` or `run.cancelled`",
      props: open(
        [...ready, attempt(4, 1), [9, { type: "run.cancelled" }]],
        20,
      ),
      shows: ["Stopped with the run", "Attempt 1 stopped"],
    },
    {
      id: "loading",
      title: "Loading",
      meaning: "The call is not here yet.",
      cause: "`call` is null and `loading` is set",
      props: { call: null, loading: true },
      shows: ["Loading the tool call"],
    },
    {
      id: "empty",
      title: "Nothing selected",
      meaning: "There is no call to show.",
      cause: "`call` is null",
      props: { call: null },
      shows: ["No tool call selected"],
    },
  ],
  View: (props) => <ToolCall {...props} />,
  code: {
    imports: 'import { ToolCall } from "@/components/brick/tool-call";',
    data: { call: ["ToolCall as Call", "core/run-state"] },
    body: (props) => `return <ToolCall ${props} />`,
  },
});
