"use client";

import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight } from "lucide-react";
import { Fragment, useId, useMemo, useState } from "react";
import {
  ariaSort,
  CELL_LABEL,
  CELL_TONE,
  FILTERS,
  indexResults,
  isFixed,
  isRegression,
  nextSort,
  ROWS_AT_ONCE,
  summarize,
  summaryLines,
  visibleCases,
  type CellLookup,
  type EvalCase,
  type EvalCell,
  type EvalColumn,
  type EvalFilter,
  type EvalResult,
  type EvalSort,
} from "../core/eval";
import { evalClass } from "../core/eval-styles";
import {
  formatCount,
  formatDuration,
  formatJson,
  plural,
  revealHidden,
} from "../core/format";
import { cx } from "../core/styles";
import { Button } from "./button";
import { Segmented, Select } from "./choice";
import { Loading, Notice } from "./notice";
import { Status } from "./status";
import { TextBlock } from "./text-block";

export type EvalTableProps = {
  /** The rows. */
  cases: readonly EvalCase[];
  /** The runs or models, in order. */
  columns: readonly EvalColumn[];
  /** A case and column without a result counts as not run. */
  results: readonly EvalResult[];
  /** The column the others are compared with, the first at the start. Null compares nothing. */
  baselineId?: string | null | undefined;
  /** Runs when somebody chooses another baseline. */
  onBaselineChange?: ((columnId: string | null) => void) | undefined;
  /** Shows a placeholder while the results load. */
  loading?: boolean | undefined;
  /** Says why the results could not be loaded. */
  error?: string | null | undefined;
  /** Adds a button to load them again. */
  onRetry?: (() => void) | undefined;
  /** The filter at first. */
  defaultFilter?: EvalFilter | undefined;
  /** The case that starts open. */
  defaultCaseId?: string | null | undefined;
};

const NO_BASELINE = "";

/** Eval cases by run or model, with what changed against a baseline. */
export function EvalTable({
  cases,
  columns,
  results,
  baselineId: givenBaseline,
  onBaselineChange,
  loading = false,
  error,
  onRetry,
  defaultFilter = "all",
  defaultCaseId = null,
}: EvalTableProps) {
  const [ownBaseline, setOwnBaseline] = useState<string | null>();
  // The columns can come later than the table.
  if (ownBaseline === undefined && columns[0]) setOwnBaseline(columns[0].id);
  const [filter, setFilter] = useState<EvalFilter>(defaultFilter);
  const [sort, setSort] = useState<EvalSort | null>(null);
  const [openCase, setOpenCase] = useState(defaultCaseId);
  const [limit, setLimit] = useState(ROWS_AT_ONCE);
  const wanted = givenBaseline === undefined ? ownBaseline : givenBaseline;
  // A column can go away while it is the baseline.
  const baselineId = columns.find(({ id }) => id === wanted)?.id ?? null;

  const cellOf = useMemo(() => indexResults(results), [results]);
  const summaries = useMemo(
    () =>
      columns.map((column) => summarize(cases, column.id, baselineId, cellOf)),
    [cases, columns, baselineId, cellOf],
  );
  const shown = useMemo(
    () => visibleCases({ cases, columns, baselineId, filter, sort, cellOf }),
    [cases, columns, baselineId, filter, sort, cellOf],
  );

  if (error || loading || cases.length === 0 || columns.length === 0) {
    return (
      <div className={evalClass.root} data-brick="eval-table">
        {error ? (
          <Notice
            alert
            title="Could not load the results"
            text={error}
            action={
              onRetry ? <Button onClick={onRetry}>Try again</Button> : null
            }
          />
        ) : loading ? (
          <Loading label="Loading the results" rows={6} />
        ) : (
          <Notice
            title="No eval cases"
            text="Cases show up here once a run has been started."
          />
        )}
      </div>
    );
  }

  const missing = summaries.reduce(
    (sum, each) => sum + each.total - each.finished,
    0,
  );
  const changeBaseline = (next: string) => {
    const id = next === NO_BASELINE ? null : next;
    if (givenBaseline === undefined) setOwnBaseline(id);
    onBaselineChange?.(id);
  };
  const header = (by: EvalSort["by"], label: string) => {
    const now = ariaSort(sort, by);
    const Icon =
      now === "none" ? ArrowUpDown : now === "ascending" ? ArrowUp : ArrowDown;
    return (
      <button
        type="button"
        className={evalClass.sort}
        onClick={() => setSort(nextSort(sort, by))}
      >
        {revealHidden(label)}
        <Icon aria-hidden="true" />
      </button>
    );
  };

  return (
    <div className={evalClass.root} data-brick="eval-table">
      <div className={evalClass.toolbar}>
        <Segmented
          label="Show"
          value={filter}
          onValueChange={setFilter}
          options={FILTERS}
        />
        <span className={evalClass.count}>
          {shown.length === cases.length
            ? plural(cases.length, "case")
            : `${formatCount(shown.length)} of ${plural(cases.length, "case")}`}
        </span>
        <div className={evalClass.baseline}>
          <span aria-hidden="true">Compare with</span>
          <Select
            label="Compare with"
            value={baselineId ?? NO_BASELINE}
            onValueChange={changeBaseline}
            options={[
              { value: NO_BASELINE, label: "Nothing" },
              ...columns.map(({ id, label }) => ({
                value: id,
                label: revealHidden(label),
              })),
            ]}
          />
        </div>
      </div>
      <p role="status" className="sr-only">
        {missing === 0
          ? "All results are in."
          : "Results are still missing. The totals count finished cases only."}
      </p>
      <div
        role="region"
        aria-label="Eval results"
        // It scrolls sideways, so the keyboard has to reach it.
        tabIndex={0}
        className={evalClass.scroller}
      >
        <table className={evalClass.table}>
          <thead>
            <tr>
              <th
                scope="col"
                className={evalClass.caseHead}
                aria-sort={ariaSort(sort, { type: "name" })}
              >
                {header({ type: "name" }, "Case")}
              </th>
              {columns.map((column, index) => {
                const by = { type: "column", columnId: column.id } as const;
                const summary = summaries[index]!;
                const lines = summaryLines(summary);
                return (
                  <th
                    key={column.id}
                    scope="col"
                    className={evalClass.headCell}
                    aria-sort={ariaSort(sort, by)}
                  >
                    {header(by, column.label)}
                    <div className={evalClass.summary}>
                      <span className={evalClass.rate}>{lines.rate}</span>
                      <span>{lines.counts}</span>
                      {lines.missing ? (
                        <span className={evalClass.missing}>
                          {lines.missing}
                        </span>
                      ) : null}
                      {column.id === baselineId ? (
                        <span>Baseline</span>
                      ) : summary.regressions > 0 ? (
                        <span className={evalClass.regressed}>
                          {plural(summary.regressions, "regression")}
                        </span>
                      ) : null}
                      {column.note ? (
                        <span>{revealHidden(column.note)}</span>
                      ) : null}
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {shown.slice(0, limit).map((each) => (
              <CaseRows
                key={each.id}
                each={each}
                columns={columns}
                baselineId={baselineId}
                cellOf={cellOf}
                open={openCase === each.id}
                onToggle={() =>
                  setOpenCase(openCase === each.id ? null : each.id)
                }
              />
            ))}
          </tbody>
        </table>
      </div>
      {shown.length === 0 ? (
        <Notice
          title={filter === "failures" ? "No failures" : "No regressions"}
          text={
            filter === "regressions" && baselineId === null
              ? "Choose a column to compare with first."
              : missing > 0
                ? "Some results are still missing."
                : undefined
          }
          action={
            <Button onClick={() => setFilter("all")}>Show all cases</Button>
          }
        />
      ) : null}
      {shown.length > limit ? (
        <div className={evalClass.more}>
          <Button onClick={() => setLimit(limit + ROWS_AT_ONCE)}>
            Show more of the {formatCount(shown.length - limit)} cases left
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function CaseRows({
  each,
  columns,
  baselineId,
  cellOf,
  open,
  onToggle,
}: {
  each: EvalCase;
  columns: readonly EvalColumn[];
  baselineId: string | null;
  cellOf: CellLookup;
  open: boolean;
  onToggle: () => void;
}) {
  const detailId = useId();
  const baseline = baselineId === null ? null : cellOf(each.id, baselineId);
  return (
    <Fragment>
      <tr className={evalClass.row} data-open={open ? "" : undefined}>
        <th scope="row" className={evalClass.caseCell}>
          <button
            type="button"
            className={evalClass.caseButton}
            aria-expanded={open}
            aria-controls={open ? detailId : undefined}
            onClick={onToggle}
          >
            <ChevronRight aria-hidden="true" className={evalClass.chevron} />
            <span dir="auto" className={evalClass.caseName}>
              {revealHidden(each.name.trim() || each.id)}
            </span>
          </button>
        </th>
        {columns.map((column) => (
          <Cell
            key={column.id}
            cell={cellOf(each.id, column.id)}
            baseline={column.id === baselineId ? null : baseline}
          />
        ))}
      </tr>
      {open ? (
        <tr id={detailId}>
          <td colSpan={columns.length + 1} className={evalClass.detailCell}>
            <div className={evalClass.detail}>
              {each.input === undefined ? null : (
                <TextBlock title="Input" text={formatJson(each.input)} />
              )}
              {each.expected === undefined ? null : (
                <TextBlock title="Expected" text={formatJson(each.expected)} />
              )}
              <div className={evalClass.compare}>
                {columns.map((column) => (
                  <Actual
                    key={column.id}
                    label={column.label}
                    cell={cellOf(each.id, column.id)}
                  />
                ))}
              </div>
            </div>
          </td>
        </tr>
      ) : null}
    </Fragment>
  );
}

function Cell({
  cell,
  baseline,
}: {
  cell: EvalCell;
  baseline: EvalCell | null;
}) {
  const regressed = baseline !== null && isRegression(cell, baseline);
  const fixed = baseline !== null && isFixed(cell, baseline);
  return (
    <td className={evalClass.cell} data-cell={cell.status}>
      <div className={evalClass.cellLine}>
        <Status tone={CELL_TONE[cell.status]} label={CELL_LABEL[cell.status]} />
        {"score" in cell && cell.score !== undefined ? (
          <span className={evalClass.score}>{cell.score.toFixed(2)}</span>
        ) : null}
      </div>
      {regressed || fixed ? (
        <span
          className={cx(
            evalClass.mark,
            regressed ? "text-destructive" : "text-brick-good",
          )}
        >
          {regressed ? "Regression" : "Fixed"}
        </span>
      ) : null}
    </td>
  );
}

function Actual({ label, cell }: { label: string; cell: EvalCell }) {
  return (
    <div className="min-w-0">
      <div className={evalClass.resultHead}>
        <Status
          tone={CELL_TONE[cell.status]}
          label={`${revealHidden(label)}: ${CELL_LABEL[cell.status]}`}
        />
        {"durationMs" in cell && cell.durationMs !== undefined ? (
          <span className={evalClass.score}>
            {formatDuration(cell.durationMs)}
          </span>
        ) : null}
      </div>
      {cell.status === "pass" || cell.status === "fail" ? (
        <TextBlock title="Actual" text={formatJson(cell.actual)} />
      ) : null}
      {cell.status === "error" ? (
        <TextBlock title="Error" tone="error" text={cell.error} />
      ) : null}
      {cell.status === "fail" && cell.reason ? (
        <p className={cx(evalClass.score, "pt-1.5")}>
          {revealHidden(cell.reason)}
        </p>
      ) : null}
    </div>
  );
}
