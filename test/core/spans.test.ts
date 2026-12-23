import { describe, expect, it } from "vitest";
import {
  barPlace,
  barText,
  branchesOf,
  nestSpans,
  rowsFor,
  timeSpans,
  type SpanNode,
  type TraceSpan,
} from "~registry/core/spans";

const span = (
  id: string,
  parentId: string | null,
  startedAt: number,
  durationMs: number | null,
): TraceSpan => ({ id, parentId, name: id, kind: "db", startedAt, durationMs });

/** `a(b c)`, with a star after a missing parent, and `o` after a circle. */
const shape = (nodes: readonly SpanNode[]): string =>
  nodes
    .map(
      (node) =>
        node.value +
        (node.cut ? { missing: "*", circle: "o" }[node.cut] : "") +
        (node.children ? `(${shape(node.children)})` : ""),
    )
    .join(" ");

const timed = (spans: readonly TraceSpan[], now?: number) =>
  timeSpans(nestSpans(spans), now);

describe("nestSpans", () => {
  it("nests by parent and orders by start", () => {
    const tree = nestSpans([
      span("c", "a", 150, 40),
      span("b", "a", 110, 20),
      span("a", null, 100, 100),
      span("d", "c", 160, 10),
    ]);
    expect(shape(tree.roots)).toBe("a(b c(d))");
    expect(tree.all.map(({ value }) => value).join("")).toBe("abcd");
    expect(timeSpans(tree).duration).toBe(100);
    expect(branchesOf(tree)).toEqual(["a", "c"]);
  });

  it("keeps spans whose parent is missing, and circles", () => {
    expect(
      shape(
        nestSpans([
          span("late", "lost", 120, 10),
          span("a", null, 100, 50),
          span("x", "y", 130, 5),
          span("y", "x", 131, 5),
          span("self", "self", 140, 1),
        ]).roots,
      ),
    ).toBe("a late* xo(y) selfo");
  });

  it("takes the last version of a span that came twice", () => {
    const { times } = timed([span("a", null, 0, null), span("a", null, 0, 9)]);
    expect(times.size).toBe(1);
    expect(times.get("a")!.duration).toBe(9);
  });

  it("lets a running span grow, and without a clock ends it with the trace", () => {
    const spans = [span("a", null, 100, null), span("b", "a", 110, 30)];
    expect(timed(spans, 200).duration).toBe(100);
    expect(timed(spans).duration).toBe(40);
  });

  it("says where a span works and where it waits", () => {
    const { times } = timed([
      span("a", null, 0, 100),
      span("b", "a", 20, 20),
      span("c", "a", 30, 20),
      // It outlives the span that started it.
      span("d", "a", 80, 90),
    ]);
    expect(times.get("a")!.parts).toEqual([
      { from: 0, to: 0.2, waiting: false },
      { from: 0.2, to: 0.5, waiting: true },
      { from: 0.5, to: 0.8, waiting: false },
      { from: 0.8, to: 1, waiting: true },
    ]);
    expect(times.get("b")!.parts).toEqual([{ from: 0, to: 1, waiting: false }]);
  });

  it("is empty without spans", () => {
    expect(nestSpans([])).toEqual({ roots: [], all: [] });
    expect(timed([], 5).duration).toBe(0);
  });

  it("goes down ten thousand levels", () => {
    const deep = Array.from({ length: 10_000 }, (_, index) =>
      span(`s${index}`, index === 0 ? null : `s${index - 1}`, index, 9),
    );
    const tree = nestSpans(deep);
    expect(tree.all.map(({ value }) => value)).toEqual(
      deep.map(({ id }) => id),
    );
    // UI SDK goes through the levels with calls, so there are not that many.
    let levels = 0;
    for (let node = tree.roots[0]; node; node = node.children?.[0]) levels++;
    expect(levels).toBe(101);
    const { times, duration } = timeSpans(tree);
    expect(duration).toBe(10_008);
    // The time that a span waits does not depend on where it stands.
    expect(times.get("s9000")).toEqual({ ...times.get("s1"), start: 9000 });
    expect(rowsFor(tree, 200, "s9000")).toBe(9001);
    expect(rowsFor(tree, 200, "s5")).toBe(200);
    expect(rowsFor(tree, 200, "gone")).toBe(200);
  });
});

it("says what a bar shows, and where it goes", () => {
  const says = (...spans: TraceSpan[]) => {
    const tree = nestSpans(spans);
    const { times } = timeSpans(tree, 4000);
    const [first] = tree.roots;
    return barText(first!, times.get(first!.value)!);
  };
  expect(
    says({
      ...span("a", "lost", 0, null),
      error: { message: "no\u202eanswer" },
    }),
  ).toBe(
    "Database, starts at 0ms, still running after 4.00s, failed: no\\u202eanswer, its parent is missing",
  );
  // Both are there, so none is missing.
  expect(says(span("x", "y", 0, 5), span("y", "x", 1, 5))).toBe(
    "Database, starts at 0ms, takes 5ms, its parent is below it",
  );
  expect(barPlace({ start: 5, duration: 10, parts: [] }, 40)).toEqual({
    "--waterfall-start": "12.5%",
    "--waterfall-size": "25%",
  });
});
