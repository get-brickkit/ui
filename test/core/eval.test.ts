import { describe, expect, it } from "vitest";
import {
  indexResults,
  summarize,
  summaryLines,
  visibleCases,
  type EvalResult,
} from "~registry/core/eval";

const cases = ["a", "b", "c", "d", "e"].map((id) => ({ id, name: id }));
const columns = [
  { id: "old", label: "old" },
  { id: "new", label: "new" },
];
const pass = (caseId: string, columnId: string, score = 1): EvalResult => ({
  caseId,
  columnId,
  status: "pass",
  actual: "",
  score,
});
const fail = (caseId: string, columnId: string): EvalResult => ({
  caseId,
  columnId,
  status: "fail",
  actual: "",
  score: 0,
});
const results: EvalResult[] = [
  ...["a", "b", "c", "d"].map((id) => pass(id, "old")),
  fail("e", "old"),
  pass("a", "new", 0.5),
  fail("b", "new"),
  { caseId: "c", columnId: "new", status: "running" },
  { caseId: "e", columnId: "new", status: "error", error: "x" },
];
const cellOf = indexResults(results);

describe("eval aggregates", () => {
  it("does not count unfinished cells as failures, and says how many are missing", () => {
    const summary = summarize(cases, "new", "old", cellOf);
    expect(summary).toMatchObject({
      total: 5,
      finished: 3,
      passed: 1,
      failed: 1,
      errored: 1,
      running: 1,
      notRun: 1,
      score: 0.25,
    });
    expect(summary.passRate).toBeCloseTo(1 / 3);
    expect(summaryLines(summary).missing).toBe("2 still missing");
  });

  it("has no pass rate before the first result", () => {
    const summary = summarize(cases, "new", null, indexResults([]));
    expect(summary.passRate).toBeNull();
    expect(summaryLines(summary).rate).toBe("No results");
  });

  it("finds regressions among finished cells only", () => {
    // c and d are not finished, and e was broken before.
    expect(summarize(cases, "new", "old", cellOf).regressions).toBe(1);
    const shown = visibleCases({
      cases,
      columns,
      baselineId: "old",
      filter: "regressions",
      sort: null,
      cellOf,
    });
    expect(shown.map((each) => each.id)).toEqual(["b"]);
  });

  it("sorts cells without a result last, in both directions", () => {
    const order = (direction: "ascending" | "descending") =>
      visibleCases({
        cases,
        columns,
        baselineId: null,
        filter: "all",
        sort: { by: { type: "column", columnId: "new" }, direction },
        cellOf,
      })
        .map((each) => each.id)
        .join("");
    expect(order("ascending")).toBe("ebacd");
    expect(order("descending")).toBe("abecd");
  });

  it("takes the later of two results for a cell", () => {
    const lookup = indexResults([fail("a", "new"), pass("a", "new")]);
    expect(lookup("a", "new").status).toBe("pass");
  });
});
