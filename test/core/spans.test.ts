import { describe, expect, it } from "vitest";
import {
  barText,
  branchesOf,
  spanTree,
  type SpanNode,
  type TraceSpan,
} from "~registry/core/spans";

const span = (
  id: string,
  parentId: string | null,
  startedAt: number,
  durationMs: number | null,
): TraceSpan => ({ id, parentId, name: id, kind: "db", startedAt, durationMs });

/** `a(b c)`, with a star on a span whose parent is missing. */
const shape = (nodes: readonly SpanNode[]): string =>
  nodes
    .map(
      (node) =>
        node.value +
        (node.orphan ? "*" : "") +
        (node.children ? `(${shape(node.children)})` : ""),
    )
    .join(" ");

describe("spanTree", () => {
  it("nests by parent and orders by start", () => {
    const { roots, duration } = spanTree([
      span("c", "a", 150, 40),
      span("b", "a", 110, 20),
      span("a", null, 100, 100),
      span("d", "c", 160, 10),
    ]);
    expect(shape(roots)).toBe("a(b c(d))");
    expect(duration).toBe(100);
    expect(branchesOf(roots)).toEqual(["a", "c"]);
  });

  it("keeps spans whose parent is missing, and circles", () => {
    expect(
      shape(
        spanTree([
          span("late", "lost", 120, 10),
          span("a", null, 100, 50),
          span("x", "y", 130, 5),
          span("y", "x", 131, 5),
          span("self", "self", 140, 1),
        ]).roots,
      ),
    ).toBe("a late* x*(y) self*");
  });

  it("takes the last version of a span that came twice", () => {
    const { roots } = spanTree([
      span("a", null, 0, null),
      span("a", null, 0, 9),
    ]);
    expect(roots).toHaveLength(1);
    expect(roots[0]!.duration).toBe(9);
  });

  it("lets a running span grow, and without a clock ends it with the trace", () => {
    const spans = [span("a", null, 100, null), span("b", "a", 110, 30)];
    expect(spanTree(spans, 200).duration).toBe(100);
    expect(spanTree(spans).duration).toBe(40);
  });

  it("says where a span works and where it waits", () => {
    const { roots } = spanTree([
      span("a", null, 0, 100),
      span("b", "a", 20, 20),
      span("c", "a", 30, 20),
      // It outlives the span that started it.
      span("d", "a", 80, 90),
    ]);
    expect(roots[0]!.parts).toEqual([
      { from: 0, to: 0.2, waiting: false },
      { from: 0.2, to: 0.5, waiting: true },
      { from: 0.5, to: 0.8, waiting: false },
      { from: 0.8, to: 1, waiting: true },
    ]);
    expect(roots[0]!.children![0]!.parts).toEqual([
      { from: 0, to: 1, waiting: false },
    ]);
  });

  it("is empty without spans", () => {
    expect(spanTree([], 5)).toEqual({ roots: [], duration: 0 });
  });
});

it("says what a bar shows", () => {
  const { roots } = spanTree([
    { ...span("a", "lost", 0, null), error: { message: "no\u202eanswer" } },
  ]);
  expect(barText(roots[0]!, "0ms", "4s")).toBe(
    "Database, starts at 0ms, still running after 4s, failed: no\\u202eanswer, its parent is missing",
  );
});
