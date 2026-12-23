"use client";

import type { CSSProperties, ReactNode } from "react";
import { plotClass } from "../core/chart-styles";
import {
  bucketText,
  OUTCOME_LABEL,
  type Outcome,
  type TrafficBucket,
} from "../core/requests";
import { cx, panelHead } from "../core/styles";
import { legendOf, readTraffic, STACK } from "../core/traffic";
import { OUTCOME_BAR, trafficClass } from "../core/traffic-styles";
import type { ChosenWindow } from "../core/window";
import { Button } from "./button";
import { Notice } from "./notice";
import { calmTexture } from "./textures";
import { useWindowPlot, WindowPlot } from "./window-plot";

export type TrafficChartProps = {
  /** The counts for each stretch of time, oldest first. `bucketRequests` makes them. */
  buckets: readonly TrafficBucket[];
  /** How long one bucket is, in milliseconds. */
  bucketMs: number;
  /** The chosen window, or null for all of the time. Get the buckets for `chartRange`, and the chart holds still while there is one. */
  window?: ChosenWindow | null | undefined;
  /** Runs while somebody chooses a window, and with null when they clear it. Without it the chart only shows. */
  onWindowChange?: ((window: ChosenWindow | null) => void) | undefined;
  /** The last bucket is still filling, so the axis ends with "now". */
  live?: boolean | undefined;
  /** The heading. */
  title?: string | undefined;
  /** More controls, after the legend. */
  actions?: ReactNode;
  /** Shows a placeholder while the counts load. */
  loading?: boolean | undefined;
  /** Says why the counts could not be loaded. */
  error?: string | null | undefined;
  /** Adds a button to load them again. */
  onRetry?: (() => void) | undefined;
  /** Classes for the outer box, for its size or to take its frame away. */
  className?: string | undefined;
};

const BARS = STACK.map((outcome) => [outcome, OUTCOME_BAR[outcome]] as const);

/** Requests over time by outcome, and the window of time to look at. */
export function TrafficChart({
  buckets: latest,
  bucketMs,
  window = null,
  onWindowChange,
  live = false,
  title = "Requests",
  actions,
  loading = false,
  error,
  onRetry,
  className,
}: TrafficChartProps) {
  const chart = useWindowPlot({
    buckets: latest,
    bucketMs,
    window,
    onWindowChange,
    gone: loading || Boolean(error),
  });
  const { buckets, shown, pressed, time } = chart;
  const traffic = readTraffic(buckets, bucketMs, window);

  const legend = (outcome: Outcome) => (
    <span key={outcome} className={trafficClass.legendItem}>
      <i
        aria-hidden="true"
        className={cx(trafficClass.swatch, OUTCOME_BAR[outcome])}
      />
      {OUTCOME_LABEL[outcome]}
    </span>
  );
  const head = (
    <header className={panelHead.root}>
      <h2 className={panelHead.title}>{title}</h2>
      <div className={trafficClass.legend}>{legendOf(buckets).map(legend)}</div>
      {actions}
    </header>
  );
  const root = {
    className: cx(trafficClass.root, className),
    style: calmTexture,
    "data-brick": "traffic-chart",
    "aria-label": title,
  };

  if (error) {
    return (
      <section {...root}>
        {head}
        <div className="grid flex-1 place-items-center">
          <Notice
            alert
            title="Could not load the traffic"
            text={error}
            action={
              onRetry ? <Button onClick={onRetry}>Try again</Button> : null
            }
          />
        </div>
      </section>
    );
  }
  if (loading) {
    return (
      <section {...root}>
        {head}
        <div role="status" className="contents">
          <span className="sr-only">Loading the traffic</span>
          <div className={trafficClass.total}>
            <span className={trafficClass.totalLoading} />
          </div>
          <div
            className={cx(plotClass.root, plotClass.still, trafficClass.plot)}
          >
            <span className={plotClass.loading} />
          </div>
          <div className={plotClass.axis} />
        </div>
      </section>
    );
  }

  return (
    <section {...root}>
      {head}
      <p
        className={trafficClass.total}
        // A long number gets smaller, so it stays on one line.
        style={{ "--length": traffic.total.length } as CSSProperties}
      >
        {traffic.total}{" "}
        <span className={trafficClass.caption}>{traffic.caption}</span>
      </p>
      <WindowPlot
        chart={chart}
        stack={BARS}
        top={traffic.top}
        textOf={bucketText}
        empty={traffic.empty ? "No requests in this time" : null}
        className={trafficClass.plot}
      />
      <div className={plotClass.axis}>
        <span className={trafficClass.readout}>
          {shown
            ? time(shown.at)
            : window
              ? time(window.from) &&
                `${time(window.from)} to ${time(window.to)}${live ? ", held" : ""}`
              : traffic.count > 0
                ? time(traffic.first)
                : ""}
          {shown && window ? ` ${bucketText(shown)}` : ""}
        </span>
        {window ? (
          <Button variant="ghost" size="text" onClick={chart.clear}>
            {live ? "Back to live" : "Show all of it"}
          </Button>
        ) : shown ? (
          <span className={trafficClass.readout}>{bucketText(shown)}</span>
        ) : (
          <>
            {onWindowChange && traffic.count > 0 ? (
              <span>Drag to zoom in</span>
            ) : null}
            <span>
              {live && !pressed
                ? "now"
                : traffic.count > 0
                  ? time(traffic.last)
                  : ""}
            </span>
          </>
        )}
      </div>
    </section>
  );
}
