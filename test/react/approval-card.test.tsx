import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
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
