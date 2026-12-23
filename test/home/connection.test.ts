import { expect, it } from "vitest";
import { begin, drop, hear, reconnect } from "@/home/connection";

const NOW = 1_800_000_000_000;
const ids = (lines: ReadonlyArray<{ id: string }>) => [
  ...new Set(lines.map(({ id }) => id)),
];

it("hears nothing without a connection, and all of it afterwards", () => {
  const first = begin(NOW);
  const live = hear(first, NOW + 5000);
  expect(live.sent.length).toBeGreaterThan(first.sent.length);
  expect(live.heard).toEqual(live.sent);

  const lost = hear(drop(live), NOW + 15_000);
  expect(lost.sent.length).toBeGreaterThan(live.sent.length);
  expect(lost.heard).toBe(live.heard);

  const back = reconnect(lost);
  expect(back.twice).toBe(3);
  expect(back.heard).toHaveLength(back.sent.length + 3);
  expect(ids(back.heard)).toEqual(ids(back.sent));
  expect(reconnect(back)).toBe(back);
});
