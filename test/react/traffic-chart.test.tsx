import {
  cleanup,
  fireEvent,
  render,
  screen,
  type RenderResult,
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { bucketRequests, type ApiRequest } from "~registry/core/requests";
import { chartRange, type ChosenWindow } from "~registry/core/window";
import { TrafficChart } from "~registry/react/traffic-chart";

const SECOND = 1000;
const START = 1_766_447_990_000;
/** One request a second. Some fail, so no two buckets look the same for long. */
const requests = Array.from({ length: 4000 }, (_, index): ApiRequest => ({
  id: String(index),
  startedAt: START - 100 * SECOND + index * SECOND,
  durationMs: 5,
  method: "GET",
  route: "/",
  status: (index * index) % 23 < 5 ? 500 : 200,
}));

function Screen({ now }: { now: number }) {
  const [window, setWindow] = useState<ChosenWindow | null>(null);
  const range = chartRange(now, 10 * SECOND, 10, window);
  return (
    <TrafficChart
      buckets={bucketRequests(requests, range, 10 * SECOND)}
      bucketMs={10 * SECOND}
      window={window}
      onWindowChange={setWindow}
      live
    />
  );
}

// Ten buckets of ten pixels.
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 100, 100),
  );
  HTMLElement.prototype.setPointerCapture = () => {};
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const plot = () => screen.getByRole("slider", { name: /Start/ }).parentElement!;
const pointer = (type: "Down" | "Move" | "Up", clientX: number) =>
  fireEvent[`pointer${type}`](plot(), {
    clientX,
    button: 0,
    pointerId: 1,
    pointerType: "mouse",
  });
/** What the chart draws and says, without the bucket under the pointer. */
const picture = ({ container }: RenderResult) => {
  fireEvent.pointerLeave(plot(), { pointerType: "mouse" });
  return container.innerHTML;
};
const text = (view: RenderResult) => view.container.textContent!;

it("holds still for an hour with a window, and then goes back to now", () => {
  const view = render(<Screen now={START} />);
  pointer("Down", 22);
  pointer("Move", 48);
  pointer("Up", 48);
  const before = picture(view);
  expect(text(view)).toContain("30 in this window");
  expect(text(view)).toContain(", held");
  for (let minute = 1; minute <= 60; minute++) {
    view.rerender(<Screen now={START + minute * 60 * SECOND} />);
  }
  expect(picture(view)).toBe(before);
  fireEvent.click(screen.getByRole("button", { name: "Back to live" }));
  expect(text(view)).toContain("in 1.7 minutes");
  expect(text(view)).not.toContain("held");
  expect(picture(view)).not.toBe(before);
});

it("holds still under a press, before and while a window is drawn", () => {
  const view = render(<Screen now={START} />);
  const bars = () =>
    [...plot().querySelectorAll("i")].map((bar) => bar.style.height).join();
  const before = bars();
  pointer("Down", 0);
  view.rerender(<Screen now={START + 95 * SECOND} />);
  expect(bars()).toBe(before);
  expect(text(view)).not.toContain("now");
  // All of the chart is no window, but the press goes on.
  pointer("Move", 100);
  view.rerender(<Screen now={START + 300 * SECOND} />);
  expect(bars()).toBe(before);
  pointer("Move", 28);
  view.rerender(<Screen now={START + 600 * SECOND} />);
  pointer("Up", 28);
  expect(bars()).toBe(before);
  expect(text(view)).toContain("30 in this window");
});

it("moves on after a click that chose nothing", () => {
  const view = render(<Screen now={START} />);
  pointer("Down", 22);
  pointer("Up", 22);
  const before = picture(view);
  view.rerender(<Screen now={START + 60 * SECOND} />);
  expect(picture(view)).not.toBe(before);
});

/** A chart whose buckets go on without looking at the window. */
const Fixed = ({ window }: { window: ChosenWindow }) => (
  <TrafficChart
    buckets={bucketRequests(
      requests,
      { from: START - 100 * SECOND, to: START },
      10 * SECOND,
    )}
    bucketMs={10 * SECOND}
    window={window}
    onWindowChange={() => {}}
  />
);

it.each([
  ["starts before", -150, -60, "40 in the part of this window", "0%", "40%"],
  ["ends after", -30, 500, "30 in the part of this window", "70%", "30%"],
  ["covers all of", -900, 900, "100 in the part of this window", "0%", "100%"],
])(
  "keeps a window that %s the chart inside of it",
  (_, from, to, says, left, width) => {
    const window = { from: START + from * SECOND, to: START + to * SECOND };
    const view = render(<Fixed window={window} />);
    expect(text(view)).toContain(says);
    const box = view.container.querySelector<HTMLElement>(".bg-primary\\/8")!;
    expect([box.style.left, box.style.width]).toEqual([left, width]);
  },
);

it.each([
  [-900, -800],
  [800, 900],
])("does not count a window that is not on the chart", (from, to) => {
  const view = render(
    <Fixed window={{ from: START + from * SECOND, to: START + to * SECOND }} />,
  );
  expect(text(view)).toContain("– this window is not on the chart");
  expect(view.container.querySelector(".bg-primary\\/8")).toBeNull();
  screen.getByRole("button", { name: "Show all of it" });
});
