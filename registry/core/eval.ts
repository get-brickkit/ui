import { formatCount, formatPercent, plural, type JsonValue } from "./format";
import type { Tone } from "./tone";

export type EvalCase = {
  id: string;
  name: string;
  input?: JsonValue;
  expected?: JsonValue;
};

/** A run or a model: one column of the table. */
export type EvalColumn = { id: string; label: string; note?: string };

export type EvalResult = { caseId: string; columnId: string } & (
  | { status: "pass"; actual: JsonValue; score?: number; durationMs?: number }
  | {
      status: "fail";
      actual: JsonValue;
      score?: number;
      reason?: string;
      durationMs?: number;
    }
  /** The case broke before it could be judged. */
  | { status: "error"; error: string; durationMs?: number }
  | { status: "running" }
);

/** A case without a result has not run yet. */
export type EvalCell = EvalResult | { status: "not-run" };

const NOT_RUN: EvalCell = { status: "not-run" };

/** Finds a cell without a scan. A later result for the same cell wins. */
export function indexResults(
  results: readonly EvalResult[],
): (caseId: string, columnId: string) => EvalCell {
  const cells = new Map<string, Map<string, EvalResult>>();
  for (const result of results) {
    let row = cells.get(result.caseId);
    if (!row) cells.set(result.caseId, (row = new Map()));
    row.set(result.columnId, result);
  }
  return (caseId, columnId) => cells.get(caseId)?.get(columnId) ?? NOT_RUN;
}
export type CellLookup = ReturnType<typeof indexResults>;

export const CELL_LABEL: Record<EvalCell["status"], string> = {
  pass: "Pass",
  fail: "Fail",
  error: "Error",
  running: "Running",
  "not-run": "Not run",
};
export const CELL_TONE: Record<EvalCell["status"], Tone> = {
  pass: "good",
  fail: "bad",
  error: "bad",
  running: "running",
  "not-run": "muted",
};

const isDone = (cell: EvalCell) =>
  cell.status !== "running" && cell.status !== "not-run";
const isBad = (cell: EvalCell) =>
  cell.status === "fail" || cell.status === "error";

/** Passed in the baseline, and does not here. Unfinished cells are neither. */
export function isRegression(cell: EvalCell, baseline: EvalCell): boolean {
  return baseline.status === "pass" && isBad(cell);
}
export function isFixed(cell: EvalCell, baseline: EvalCell): boolean {
  return cell.status === "pass" && isBad(baseline);
}

export type EvalSummary = {
  total: number;
  passed: number;
  failed: number;
  errored: number;
  running: number;
  notRun: number;
  /** Finished cells. The pass rate is a share of these, never of `total`. */
  finished: number;
  /** Null until something has finished. */
  passRate: number | null;
  /** The mean of the cells that have a score, or null. */
  score: number | null;
  regressions: number;
  fixed: number;
};

export function summarize(
  cases: readonly EvalCase[],
  columnId: string,
  baselineId: string | null,
  cellOf: CellLookup,
): EvalSummary {
  const count = { pass: 0, fail: 0, error: 0, running: 0, "not-run": 0 };
  let scored = 0;
  let scores = 0;
  let regressions = 0;
  let fixed = 0;
  for (const each of cases) {
    const cell = cellOf(each.id, columnId);
    count[cell.status]++;
    if ("score" in cell && cell.score !== undefined) {
      scored++;
      scores += cell.score;
    }
    if (baselineId !== null && baselineId !== columnId) {
      const baseline = cellOf(each.id, baselineId);
      if (isRegression(cell, baseline)) regressions++;
      if (isFixed(cell, baseline)) fixed++;
    }
  }
  const finished = count.pass + count.fail + count.error;
  return {
    total: cases.length,
    passed: count.pass,
    failed: count.fail,
    errored: count.error,
    running: count.running,
    notRun: count["not-run"],
    finished,
    passRate: finished === 0 ? null : count.pass / finished,
    score: scored === 0 ? null : scores / scored,
    regressions,
    fixed,
  };
}

/** The lines under a column's name. */
export function summaryLines(summary: EvalSummary): {
  rate: string;
  counts: string;
  missing: string | null;
} {
  const missing = summary.total - summary.finished;
  return {
    rate: formatPercent(summary.passRate),
    counts: [
      `${formatCount(summary.passed)} of ${formatCount(summary.finished)} passed`,
      summary.errored > 0 ? plural(summary.errored, "error") : null,
      summary.score === null ? null : `score ${summary.score.toFixed(2)}`,
    ]
      .filter(Boolean)
      .join(", "),
    missing: missing === 0 ? null : `${formatCount(missing)} still missing`,
  };
}

export type EvalFilter = "all" | "failures" | "regressions";
export const FILTERS: ReadonlyArray<readonly [EvalFilter, string]> = [
  ["all", "All"],
  ["failures", "Failures"],
  ["regressions", "Regressions"],
];

export type EvalSort = {
  /** `name`, or the id of a column. */
  by: { type: "name" } | { type: "column"; columnId: string };
  direction: "ascending" | "descending";
};

/** What pressing a column header does: worst first, then best, then as given. */
export function nextSort(
  sort: EvalSort | null,
  by: EvalSort["by"],
): EvalSort | null {
  const same =
    sort !== null &&
    sort.by.type === by.type &&
    (by.type === "name" ||
      (sort.by.type === "column" && sort.by.columnId === by.columnId));
  if (!same) return { by, direction: "ascending" };
  return sort.direction === "ascending"
    ? { by, direction: "descending" }
    : null;
}

export function ariaSort(
  sort: EvalSort | null,
  by: EvalSort["by"],
): "ascending" | "descending" | "none" {
  // The third press takes the sort away, so ask what the next one would do.
  const next = nextSort(sort, by);
  if (next === null) return "descending";
  return next.direction === "descending" ? "ascending" : "none";
}

const ORDER: Record<EvalCell["status"], number> = {
  error: 0,
  fail: 1,
  pass: 2,
  running: 3,
  "not-run": 4,
};

/** Rows put in the page at a time. */
export const ROWS_AT_ONCE = 200;

/** The rows to show: filtered against the baseline, then sorted. */
export function visibleCases(args: {
  cases: readonly EvalCase[];
  columns: readonly EvalColumn[];
  baselineId: string | null;
  filter: EvalFilter;
  sort: EvalSort | null;
  cellOf: CellLookup;
}): EvalCase[] {
  const { cases, columns, baselineId, filter, sort, cellOf } = args;
  const kept = cases.filter((each) => {
    if (filter === "all") return true;
    return columns.some((column) => {
      const cell = cellOf(each.id, column.id);
      if (filter === "failures") return isBad(cell);
      return (
        baselineId !== null &&
        column.id !== baselineId &&
        isRegression(cell, cellOf(each.id, baselineId))
      );
    });
  });
  if (!sort) return kept;
  const { by } = sort;
  const sign = sort.direction === "ascending" ? 1 : -1;
  if (by.type === "name") {
    // A fixed locale, so the server and the browser sort the same way.
    return kept.sort((a, b) => sign * a.name.localeCompare(b.name, "en"));
  }
  return kept.sort((a, b) => {
    const left = cellOf(a.id, by.columnId);
    const right = cellOf(b.id, by.columnId);
    // Cells without a result go last either way.
    if (isDone(left) !== isDone(right)) return isDone(left) ? -1 : 1;
    const rank = ORDER[left.status] - ORDER[right.status];
    if (rank !== 0) return isDone(left) ? sign * rank : rank;
    return sign * (scoreOf(left) - scoreOf(right));
  });
}

const scoreOf = (cell: EvalCell) => ("score" in cell ? (cell.score ?? 0) : 0);
