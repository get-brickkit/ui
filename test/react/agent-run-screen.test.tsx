import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { RunEventBody } from "~registry/core/run-events";
import { emptyRun, reduceRun } from "~registry/core/run-state";
import { AgentRunScreen } from "~registry/react/agent-run-screen";
import { log, LOGS } from "../logs";

afterEach(cleanup);

const asked: RunEventBody[] = [
  { type: "run.started" },
  { type: "tool.started", callId: "a", name: "deploy" },
  { type: "tool.input.completed", callId: "a", input: { to: "prod" } },
  { type: "approval.requested", callId: "a" },
];
const runOf = (id: string, ...events: RunEventBody[]) =>
  log(...events).reduce(reduceRun, emptyRun(id));
const button = (name: string) => screen.getByRole("button", { name });
const settle = () => act(async () => void (await Promise.resolve()));

describe("AgentRunScreen without submissions", () => {
  it("sends one decision, and offers to send it again when that fails", async () => {
    const onDecide = vi
      .fn()
      .mockRejectedValueOnce(new Error("Offline."))
      .mockResolvedValue(undefined);
    render(<AgentRunScreen run={runOf("r", ...asked)} onDecide={onDecide} />);
    fireEvent.click(button("Approve"));
    fireEvent.click(button("Approve"));
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Your answer was not sent. Offline.",
    );
    expect(onDecide).toHaveBeenCalledTimes(1);
    fireEvent.click(button("Send approval again"));
    await settle();
    expect(onDecide).toHaveBeenCalledTimes(2);
  });

  it("knows its own decision in the record that stays", async () => {
    const onDecide = async () => {};
    const view = render(
      <AgentRunScreen run={runOf("r", ...asked)} onDecide={onDecide} />,
    );
    fireEvent.click(button("Approve"));
    await settle();
    const decided: RunEventBody = {
      type: "approval.resolved",
      callId: "a",
      decision: "approved",
      decidedBy: "you",
    };
    view.rerender(
      <AgentRunScreen
        run={runOf("r", ...asked, decided)}
        onDecide={onDecide}
      />,
    );
    expect(view.container.textContent).toContain("Approved by you.");
    expect(view.container.textContent).not.toContain("while you were looking");
  });
});

it("starts another run at its newest step, and keeps the step of the same one", () => {
  const events = LOGS["approved after a retry"]!.slice(0, 6);
  const run = (id: string) => events.reduce(reduceRun, emptyRun(id));
  const view = render(<AgentRunScreen run={run("one")} />);
  fireEvent.click(screen.getAllByRole("row")[1]!);
  screen.getByText("Selected step");
  view.rerender(<AgentRunScreen run={null} />);
  view.rerender(<AgentRunScreen run={run("one")} />);
  screen.getByText("Selected step");
  view.rerender(<AgentRunScreen run={run("two")} />);
  screen.getByText("Newest step");
});
