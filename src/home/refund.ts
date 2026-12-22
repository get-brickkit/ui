import type {
  Decision,
  RunEvent,
  RunEventBody,
} from "~registry/core/run-events";
import { emptyRun, reduceRun, type RunState } from "~registry/core/run-state";
import type { JsonValue } from "~registry/core/format";

/*
 * The run in the Components section: a refund that needs a person. The first
 * part is over when the page opens, and the rest follows the decision.
 */

export const RUN_ID = "refund_58213";
/** Seconds between the start of the run and the moment it is first shown. */
export const SHOWN_AT = 27;

type Timed = readonly [second: number, body: RunEventBody];

const call = (
  from: number,
  callId: string,
  messageId: string,
  name: string,
  title: string,
  input: JsonValue,
): Timed[] => [
  [from, { type: "tool.started", callId, name, title, messageId }],
  [from + 0.8, { type: "tool.input.completed", callId, input }],
];

const BEFORE: Timed[] = [
  [0, { type: "run.started", title: "Refund for order 58213" }],
  [
    1,
    {
      type: "text.delta",
      messageId: "m1",
      delta:
        "The customer writes that the plates arrived broken. I will look up the order and the payment.",
    },
  ],
  ...call(3, "order", "m1", "orders.find", "Find order 58213", {
    order: 58213,
  }),
  [3.8, { type: "tool.attempt.started", callId: "order", attempt: 1 }],
  [
    6.1,
    {
      type: "tool.attempt.succeeded",
      callId: "order",
      attempt: 1,
      output: { total: 940, currency: "USD", delivered: "Dec 20" },
    },
  ],
  ...call(6.4, "payment", "m1", "payments.get", "Read the payment", {
    order: 58213,
  }),
  [7.2, { type: "tool.attempt.started", callId: "payment", attempt: 1 }],
  [
    10.2,
    {
      type: "tool.attempt.failed",
      callId: "payment",
      attempt: 1,
      error: "504 from payments.internal",
      retryAt: 13_200,
    },
  ],
  [13.2, { type: "tool.attempt.started", callId: "payment", attempt: 2 }],
  [
    15.4,
    {
      type: "tool.attempt.succeeded",
      callId: "payment",
      attempt: 2,
      output: { status: "captured", card: "4417", refunded: 0 },
    },
  ],
  [
    17,
    {
      type: "text.delta",
      messageId: "m2",
      delta:
        "It was paid in full and nothing was refunded yet. A refund over $500 needs a person.",
    },
  ],
  ...call(19, "refund", "m2", "orders.refund", "Refund $940 for order 58213", {
    order: 58213,
    amount: 940,
    currency: "USD",
    to: "card 4417",
  }),
  [
    20,
    {
      type: "approval.requested",
      callId: "refund",
      summary: "Returns $940.00 to the card that ends in 4417.",
      risk: "high",
      expiresAt: 620_000,
    },
  ],
];

const AFTER: Record<Decision, Timed[]> = {
  approved: [
    [0.6, { type: "tool.attempt.started", callId: "refund", attempt: 1 }],
    [
      3.4,
      {
        type: "tool.attempt.succeeded",
        callId: "refund",
        attempt: 1,
        output: { refunded: 940, currency: "USD", arrives: "Dec 29" },
      },
    ],
    [
      4.2,
      {
        type: "text.delta",
        messageId: "m3",
        delta:
          "The refund is on its way. I told the customer to expect it on December 29.",
      },
    ],
    [5, { type: "run.finished" }],
  ],
  denied: [
    [
      1,
      {
        type: "text.delta",
        messageId: "m3",
        delta:
          "I did not refund the order. I told the customer that a person will write back.",
      },
    ],
    [2, { type: "run.finished" }],
  ],
};

/** The events so far of a run that began at `origin`, in epoch milliseconds. */
export const eventsSince = (origin: number): RunEvent[] =>
  BEFORE.map(([second, body], index) => {
    const event = { seq: index + 1, at: origin + second * 1000, ...body };
    // These two times are written as milliseconds since the run began.
    if (event.type === "tool.attempt.failed" && event.retryAt) {
      event.retryAt += origin;
    }
    if (event.type === "approval.requested" && event.expiresAt) {
      event.expiresAt += origin;
    }
    return event;
  });

export const runOf = (events: readonly RunEvent[]): RunState =>
  events.reduce(reduceRun, emptyRun(RUN_ID));

export const decisionOf = (
  decision: Decision,
  reason: string,
): RunEventBody => ({
  type: "approval.resolved",
  callId: "refund",
  decision,
  decidedBy: "you",
  ...(reason ? { reason } : {}),
});

/** What the run does once somebody has decided, and after how many seconds. */
export const eventsAfter = (decision: Decision, reason: string): Timed[] => [
  [0, decisionOf(decision, reason)],
  ...AFTER[decision],
];
