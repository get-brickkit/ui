import { fillStyle } from "@/lib/dither";
import {
  formatMetric,
  historyPieces,
  metricClass,
  PLOT,
  type MetricTone,
  type MetricUnit,
} from "../core/metric";
import { cx, panelHead } from "../core/styles";
import { Button } from "./button";

export type MetricCardProps = {
  /** What the number is. */
  label: string;
  /** The number, or null when there is nothing to work it out from. */
  value: number | null;
  /** How it reads. A rate is from 0 to 1, and a duration is in milliseconds. */
  unit?: MetricUnit | undefined;
  /** The same number over time, oldest first. A null leaves a hole. */
  history?: ReadonlyArray<number | null> | undefined;
  /** `bad` for a number that counts failures. */
  tone?: MetricTone | undefined;
  /** A few words beside the label, such as the time it covers. */
  note?: string | undefined;
  /** Shows a placeholder while the number loads. */
  loading?: boolean | undefined;
  /** Says why the number could not be loaded. */
  error?: string | null | undefined;
  /** Adds a button to load it again. */
  onRetry?: (() => void) | undefined;
  /** Classes for the outer box, for its size or to take its frame away. */
  className?: string | undefined;
};

/** Dense at the line and gone at the foot. */
const fade = fillStyle("gradient", {
  color: "currentColor",
  edge: "top",
  from: 0.7,
  to: 0,
  length: 19,
  matrix: "bayer8",
});

/** One number, with a small history of it. */
export function MetricCard({
  label,
  value,
  unit = "count",
  history = [],
  tone = "neutral",
  note,
  loading = false,
  error,
  onRetry,
  className,
}: MetricCardProps) {
  const known = history.filter((each) => each !== null);
  return (
    <section
      className={cx(metricClass.root, className)}
      data-brick="metric-card"
      aria-label={label}
    >
      <header className={panelHead.root}>
        <h2 className={panelHead.title}>{label}</h2>
        {note ? (
          <span className="text-xs text-muted-foreground">{note}</span>
        ) : null}
      </header>
      {error ? (
        <div className="mt-auto flex flex-col items-start gap-2">
          <p role="alert" className={metricClass.error}>
            Could not load it: {error}
          </p>
          {onRetry ? <Button onClick={onRetry}>Try again</Button> : null}
        </div>
      ) : loading ? (
        <div role="status" className="contents">
          <span className="sr-only">Loading {label.toLowerCase()}</span>
          <div className={metricClass.loadingPlot} />
          <div className={metricClass.loadingValue} />
        </div>
      ) : (
        <>
          <div
            aria-hidden="true"
            className={cx(metricClass.plot, metricClass.tone[tone])}
          >
            {historyPieces(history).map((piece) => (
              <div key={piece.line} className="contents">
                <div
                  className={metricClass.area}
                  style={{ clipPath: piece.area }}
                >
                  <div className="size-full" style={fade} />
                </div>
                <svg
                  viewBox={`0 0 ${PLOT.width} ${PLOT.height}`}
                  preserveAspectRatio="none"
                  className={metricClass.line}
                >
                  <path d={piece.line} vectorEffect="non-scaling-stroke" />
                </svg>
              </div>
            ))}
          </div>
          <p className={metricClass.value}>
            {value === null ? (
              <>
                <span aria-hidden="true">–</span>
                <span className="sr-only">No data</span>
              </>
            ) : (
              formatMetric(value, unit)
            )}
          </p>
          {known.length > 1 ? (
            <p className="sr-only">
              Before that it was between{" "}
              {formatMetric(Math.min(...known), unit)} and{" "}
              {formatMetric(Math.max(...known), unit)}.
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
