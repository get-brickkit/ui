import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { RequestsScreen } from "~registry/react/requests-screen";
import { requestFeed } from "~registry/core/requests-example";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("holds still while it is paused, also when another screen moves on", () => {
  const { rerender } = render(<RequestsScreen paused />);
  const total = () => screen.getByRole("heading", { name: /^Request log/ });
  const newest = () => screen.getAllByRole("option")[0]!.textContent;
  const before = [total().textContent, newest()];
  const stop = requestFeed.subscribe(() => {});
  act(() => void vi.advanceTimersByTime(60_000));
  rerender(<RequestsScreen paused className="again" />);
  expect([total().textContent, newest()]).toEqual(before);
  rerender(<RequestsScreen />);
  expect(newest()).not.toBe(before[1]);
  stop();
});
