"use client";

import { formatClock, formatLatency } from "../core/format";
import { responseClass } from "../core/response-chart-styles";
import { historyPieces, PLOT } from "../core/series";
import { cx } from "../core/styles";
import {
  beganText,
  everyText,
  readResponse,
  responseText,
  type KnownState,
  type ResponsePoint,
} from "../core/uptime";
import { Button } from "./button";
import { Notice } from "./notice";
import { calmTexture } from "./textures";
import { useInBrowser } from "./use-now";

export type ResponseChartProps = {
  /** How long the answers took, oldest first. `responsePoints` makes them from checks. */
  points: readonly ResponsePoint[];
  /** How long one point is, in milliseconds. */
  stepMs: number;
  /** How the service is now. `stateAt` knows when nobody can tell. */
  state?: KnownState | undefined;
  /** When it went down, or when it was checked last if nobody can tell. Epoch milliseconds. */
  since?: number | null | undefined;
  /** How often it is checked, in milliseconds. */
  everyMs?: number | undefined;
  /** Names the chart for screen readers. */
  label?: string | undefined;
  /** Shows a placeholder while the answers load. */
  loading?: boolean | undefined;
  /** Says why the answers could not be loaded. */
  error?: string | null | undefined;
  /** Adds a button to load them again. */
  onRetry?: (() => void) | undefined;
  /** Classes for the outer box, for its size or to take its frame away. */
  className?: string | undefined;
};

/** How long a service takes to answer, with the times it did not. */
export function ResponseChart({
  points,
  stepMs,
  state = "up",
  since = null,
  everyMs,
  label = "Response time",
  loading = false,
  error,
  onRetry,
  className,
}: ResponseChartProps) {
  const inBrowser = useInBrowser();
  const chart = readResponse(points);
  const clock =
    since === null || !inBrowser ? null : formatClock(since).slice(0, 5);
  const root = {
    className: cx(responseClass.root, className),
    style: calmTexture,
    "data-brick": "response-chart",
    "aria-label": label,
  };
  if (error) {
    return (
      <section {...root}>
        <Notice
          alert
          title="Could not load the response times"
          text={error}
          action={onRetry ? <Button onClick={onRetry}>Try again</Button> : null}
        />
      </section>
    );
  }
  if (loading) {
    return (
      <section {...root}>
        <div role="status">
          <span className="sr-only">Loading the response times</span>
          <div className={responseClass.now}>
            <div className={responseClass.loadingNow} />
          </div>
          <div className={responseClass.loadingPlot} />
          <div className={responseClass.axis} />
        </div>
      </section>
    );
  }
  const { headline, tone, note, end } = responseText(state, chart, clock);
  const fact = (name: string, value: string) => (
    <div className={responseClass.fact}>
      <dt>{name}</dt>
      <dd className={responseClass.value}>{value}</dd>
    </div>
  );
  return (
    <section {...root}>
      <div className={responseClass.head}>
        <p className={cx(responseClass.now, tone && responseClass[tone])}>
          {headline}
        </p>
        <p className={responseClass.note}>{note}</p>
        <dl className={responseClass.facts}>
          {chart.usual === null
            ? null
            : fact("Usual", formatLatency(chart.usual))}
          {chart.slow === null
            ? null
            : fact("Slowest 5%", formatLatency(chart.slow))}
          {everyMs === undefined
            ? null
            : fact("Checked every", everyText(everyMs))}
        </dl>
      </div>
      <div aria-hidden="true" className={responseClass.plot}>
        {historyPieces(chart.history).map((piece) => (
          <div key={piece.line} className="contents">
            <div
              className={responseClass.area}
              style={{ clipPath: piece.area }}
            >
              <div className={responseClass.shade} />
            </div>
            <svg
              viewBox={`0 0 ${PLOT.width} ${PLOT.height}`}
              preserveAspectRatio="none"
              className={responseClass.line}
            >
              <path d={piece.line} vectorEffect="non-scaling-stroke" />
            </svg>
          </div>
        ))}
        {chart.outages.map(({ left, width }) => (
          <div
            key={left}
            className={responseClass.outage}
            style={{ left: `${left}%`, width: `${width}%` }}
          />
        ))}
        {chart.usual === null && chart.outages.length === 0 ? (
          <p className={responseClass.empty}>No checks in this time</p>
        ) : null}
      </div>
      <div className={responseClass.axis}>
        <span>{beganText(points.length * stepMs)}</span>
        <span className={tone === "bad" ? responseClass.bad : ""}>{end}</span>
      </div>
      <p className="sr-only">{chart.words(stepMs)}</p>
    </section>
  );
}
