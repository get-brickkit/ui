import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { approvalView } from "~registry/core/approval";
import {
  emptyRun,
  findTool,
  reduceRun,
  type ToolCall,
} from "~registry/core/run-state";
import { ApprovalCard } from "~registry/react/approval-card";
import type { RunEventBody } from "~registry/core/run-events";
import { log } from "../logs";

afterEach(cleanup);

const asked: RunEventBody[] = [
  { type: "run.started" },
  { type: "tool.started", callId: "a", name: "deploy" },
  { type: "tool.input.completed", callId: "a", input: { to: "prod" } },
  { type: "approval.requested", callId: "a" },
];
const callAfter = (...more: RunEventBody[]): ToolCall =>
  findTool(log(...asked, ...more).reduce(reduceRun, emptyRun("r")), "a")!;

const button = (name: string) => screen.getByRole("button", { name });
const settle = () => act(() => Promise.resolve());

it("does not credit somebody else with a decision that got through", () => {
  const call = callAfter({
    type: "approval.resolved",
    callId: "a",
    decision: "approved",
  });
  const message = (decision: "approved" | "denied") =>
    approvalView({
      call,
      submission: { status: "failed", decision, reason: "", error: "Timeout" },
      watched: true,
      now: null,
    })!.message;
  expect(message("approved")).toBeNull();
  expect(message("denied")).toBe(
    "Someone else approved this before your answer arrived.",
  );
});

describe("ApprovalCard", () => {
  it("sends one decision for a double click", async () => {
    const onDecide = vi.fn(() => new Promise(() => {}));
    render(<ApprovalCard call={callAfter()} onDecide={onDecide} />);
    fireEvent.click(button("Approve"));
    fireEvent.click(button("Approve"));
    fireEvent.click(button("Deny"));
    await settle();
    expect(onDecide).toHaveBeenCalledTimes(1);
    expect(onDecide).toHaveBeenCalledWith("approved", "");
  });

  it("does not say approved until the run does", async () => {
    const view = render(
      <ApprovalCard call={callAfter()} onDecide={async () => {}} />,
    );
    fireEvent.click(button("Approve"));
    await settle();
    await settle();
    expect(screen.getByText("Needs approval")).toBeTruthy();
    expect(screen.queryByText("Approved")).toBeNull();
    view.rerender(
      <ApprovalCard
        call={callAfter({
          type: "approval.resolved",
          callId: "a",
          decision: "approved",
          decidedBy: "you",
        })}
        onDecide={async () => {}}
      />,
    );
    expect(screen.getByText("Approved")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Approve" })).toBeNull();
  });

  it("sends the reason, and can send it again after a failure", async () => {
    const onDecide = vi
      .fn()
      .mockRejectedValueOnce(new Error("Offline."))
      .mockResolvedValue(undefined);
    render(<ApprovalCard call={callAfter()} onDecide={onDecide} />);
    fireEvent.input(screen.getByLabelText("Reason (optional)"), {
      target: { value: " Too risky " },
    });
    fireEvent.click(button("Deny"));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Your answer was not sent. Offline.",
    );
    fireEvent.click(button("Send denial again"));
    await settle();
    expect(onDecide.mock.calls).toEqual([
      ["denied", "Too risky"],
      ["denied", "Too risky"],
    ]);
  });

  it("never sends the reason of one call with the next", async () => {
    const onDecide = vi.fn(async () => {});
    const call = callAfter();
    const next = { ...call, callId: "b" };
    const reason = () =>
      screen.getByLabelText<HTMLInputElement>("Reason (optional)");
    const view = render(<ApprovalCard call={call} onDecide={onDecide} />);
    fireEvent.input(reason(), { target: { value: "Not on a Friday" } });
    view.rerender(<ApprovalCard call={next} onDecide={onDecide} />);
    expect(reason().value).toBe("");
    fireEvent.click(button("Approve"));
    await settle();
    expect(onDecide.mock.calls).toEqual([["approved", ""]]);
    view.rerender(<ApprovalCard call={call} onDecide={onDecide} />);
    expect(reason().value).toBe("Not on a Friday");
  });

  it("does not say that somebody watched a call it never showed", () => {
    const view = render(
      <ApprovalCard call={callAfter()} onDecide={() => {}} />,
    );
    const decided = callAfter({
      type: "approval.resolved",
      callId: "a",
      decision: "denied",
      decidedBy: "Dana",
    });
    view.rerender(
      <ApprovalCard call={{ ...decided, callId: "b" }} onDecide={() => {}} />,
    );
    expect(screen.getByText(/Denied by Dana\./)).toBeTruthy();
  });

  it("says who was faster", () => {
    const props = { onDecide: () => {} };
    const view = render(<ApprovalCard call={callAfter()} {...props} />);
    view.rerender(
      <ApprovalCard
        call={callAfter({
          type: "approval.resolved",
          callId: "a",
          decision: "denied",
          decidedBy: "Dana",
        })}
        {...props}
      />,
    );
    expect(
      screen.getByText(/Dana denied this while you were looking\./),
    ).toBeTruthy();
  });
});
