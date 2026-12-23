"use client";

import {
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { fillStyle } from "@/lib/dither";
import { formatCount, formatMoment } from "../core/format";
import {
  bucketText,
  bucketTotal,
  OUTCOME_LABEL,
  scaleTop,
  spanText,
  windowIndexes,
  windowOf,
  type Outcome,
  type TimeWindow,
  type TrafficBucket,
} from "../core/requests";
import { cx, panelHead } from "../core/styles";
import { OUTCOME_BAR, trafficClass } from "../core/traffic-styles";
import { Button } from "./button";
import { Notice } from "./notice";
import { useInBrowser } from "./use-now";

export type TrafficChartProps = {
  /** The counts for each stretch of time, oldest first. `bucketRequests` makes them. */
  buckets: readonly TrafficBucket[];
  /** How long one bucket is, in milliseconds. */
  bucketMs: number;
  /** The chosen window, or null for all of the time. */
  window?: TimeWindow | null | undefined;
  /** Runs while somebody chooses a window, and with null when they clear it. Without it the chart only shows. */
  onWindowChange?: ((window: TimeWindow | null) => void) | undefined;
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

/** From the top of a bar to its foot. */
const STACK = ["running", "server", "client", "ok"] as const;
const LEGEND = ["ok", "client", "server"] as const;

/** Dense at the top of a bar, and thinner below, however tall the bar is. */
const calm = fillStyle("gradient", {
  edge: "top",
  from: 0.86,
  to: 0.14,
  length: 86,
  matrix: "bayer8",
});
const texture = {
  "--calm-image": calm.maskImage,
  "--calm-position": calm.maskPosition,
  "--calm-repeat": calm.maskRepeat,
  "--calm-size": calm.maskSize,
} as CSSProperties;
const { backgroundColor: _, ...hatched } = fillStyle("hatched");

/** How far a press moves before it is a drag, in buckets. */
const DRAG = 0.6;

/** Requests over time by outcome, and the window of time to look at. */
export function TrafficChart({
  buckets,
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
  const inBrowser = useInBrowser();
  const plot = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number | null>(null);
  // Where the drag holds on, and the window to go back to if it is cancelled.
  const drag = useRef<{
    from: number;
    grabbed: boolean;
    moved: boolean;
    before: TimeWindow | null;
  } | null>(null);

  const count = buckets.length;
  const axisMs = count * bucketMs;
  const [start, end] = windowIndexes(buckets, bucketMs, window);
  const inside = buckets.slice(start, end);
  const total = inside.reduce((sum, each) => sum + bucketTotal(each), 0);
  const missing = inside.filter((each) => each.missing).length;
  const top = scaleTop(buckets);
  const time = (at: number) => (inBrowser ? formatMoment(at, axisMs) : "");

  const choose = (from: number, to: number) => {
    const next = windowOf(buckets, bucketMs, from, to);
    if (next?.from !== window?.from || next?.to !== window?.to) {
      onWindowChange?.(next);
    }
  };

  /** Where the pointer is, in buckets from the left. */
  const positionOf = (event: PointerEvent) => {
    const box = plot.current!.getBoundingClientRect();
    const share = (event.clientX - box.left) / box.width;
    return Math.min(count, Math.max(0, share * count));
  };
  const press = (event: PointerEvent<HTMLDivElement>) => {
    if (!onWindowChange || count === 0 || event.button !== 0) return;
    const { edge } = (event.target as HTMLElement).dataset;
    drag.current = {
      // An edge moves on its own, so the drag holds on to the other one.
      from: edge ? (edge === "start" ? end : start) : positionOf(event),
      grabbed: edge !== undefined,
      moved: false,
      before: window,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent) => {
    if (count === 0) return;
    const at = positionOf(event);
    const held = drag.current;
    if (event.pointerType === "mouse" || held) {
      setActive(Math.min(count - 1, Math.floor(at)));
    }
    if (!held) return;
    if (held.grabbed) {
      const edge = Math.round(at);
      if (edge !== held.from) {
        choose(Math.min(edge, held.from), Math.max(edge, held.from));
      }
    } else if (held.moved || Math.abs(at - held.from) > DRAG) {
      held.moved = true;
      choose(
        Math.floor(Math.min(at, held.from)),
        Math.ceil(Math.max(at, held.from)),
      );
    }
  };
  const release = (event: PointerEvent) => {
    const held = drag.current;
    drag.current = null;
    if (event.pointerType === "mouse" || count === 0) return;
    // A tap reads out a bucket, and a second one puts it away.
    const tapped = Math.min(count - 1, Math.floor(positionOf(event)));
    setActive(
      held?.moved || held?.grabbed || tapped === active ? null : tapped,
    );
  };
  const cancel = () => {
    // The finger went on to scroll the page.
    const held = drag.current;
    drag.current = null;
    setActive(null);
    if (held?.moved) onWindowChange?.(held.before);
  };

  const steer = (edge: "start" | "end") => (event: KeyboardEvent) => {
    const page = Math.max(1, Math.round(count / 8));
    const by: Record<string, number> = {
      ArrowLeft: -1,
      ArrowDown: -1,
      ArrowRight: 1,
      ArrowUp: 1,
      PageDown: -page,
      PageUp: page,
      Home: -count,
      End: count,
    };
    if (event.key === "Escape" && window) onWindowChange?.(null);
    else if (by[event.key] === undefined) return;
    else if (edge === "start") {
      const next = Math.max(0, Math.min(end - 1, start + by[event.key]!));
      choose(next, end);
      setActive(next);
    } else {
      const next = Math.max(start + 1, Math.min(count, end + by[event.key]!));
      choose(start, next);
      setActive(next - 1);
    }
    event.preventDefault();
  };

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
      <div className={trafficClass.legend}>
        {LEGEND.map(legend)}
        {buckets.some((each) => each.running > 0) ? legend("running") : null}
      </div>
      {actions}
    </header>
  );
  const root = {
    className: cx(trafficClass.root, className),
    style: texture,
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
          <div className={cx(trafficClass.plot, "cursor-default")}>
            <span className={cx(trafficClass.totalLoading, "size-full")} />
          </div>
          <div className={trafficClass.axis} />
        </div>
      </section>
    );
  }

  const shown = active === null ? undefined : buckets[active];
  const thumb = (edge: "start" | "end") => {
    const at = edge === "start" ? start : end;
    const bucket = buckets[edge === "start" ? start : end - 1];
    return (
      <div
        role="slider"
        tabIndex={0}
        aria-label={
          edge === "start" ? "Start of the window" : "End of the window"
        }
        aria-valuemin={0}
        aria-valuemax={count}
        aria-valuenow={at}
        aria-valuetext={
          bucket
            ? `${time(edge === "start" ? bucket.at : bucket.at + bucketMs)}, next to it ${bucketText(bucket)}`
            : "Outside of the chart"
        }
        data-edge={edge}
        data-idle={window === null || undefined}
        className={trafficClass.thumb}
        style={{ left: `${(at / count) * 100}%` }}
        onKeyDown={steer(edge)}
        onFocus={(event) =>
          event.currentTarget.matches(":focus-visible") &&
          setActive(edge === "start" ? start : end - 1)
        }
        onBlur={() => setActive(null)}
      />
    );
  };

  return (
    <section {...root}>
      {head}
      <p className={trafficClass.total}>
        {formatCount(total)}{" "}
        <span className={trafficClass.caption}>
          {window ? "in this window" : `in ${spanText(axisMs)}`}
          {missing > 0
            ? `, with ${spanText(missing * bucketMs)} not fully recorded`
            : ""}
        </span>
      </p>
      <div
        ref={plot}
        className={cx(trafficClass.plot, !onWindowChange && "cursor-default")}
        onPointerDown={press}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={cancel}
        onPointerLeave={(event) =>
          event.pointerType === "mouse" && !drag.current && setActive(null)
        }
      >
        {buckets.map((bucket, index) => (
          <div
            key={bucket.at}
            aria-hidden="true"
            className={trafficClass.column}
            data-active={index === active || undefined}
            data-out={index < start || index >= end || undefined}
          >
            {bucket.missing ? (
              <i className={trafficClass.noData} style={hatched} />
            ) : null}
            {STACK.map((outcome) =>
              bucket[outcome] > 0 ? (
                <i
                  key={outcome}
                  className={cx(trafficClass.bar, OUTCOME_BAR[outcome])}
                  style={{ height: `${(bucket[outcome] / top) * 100}%` }}
                />
              ) : null,
            )}
          </div>
        ))}
        {buckets.every((each) => !each.missing && bucketTotal(each) === 0) ? (
          <p className={trafficClass.empty}>No requests in this time</p>
        ) : null}
        {window && end > start ? (
          <div
            className={trafficClass.window}
            style={{
              left: `${(start / count) * 100}%`,
              width: `${((end - start) / count) * 100}%`,
            }}
          />
        ) : null}
        {onWindowChange && count > 0 ? (
          <>
            {thumb("start")}
            {thumb("end")}
          </>
        ) : null}
      </div>
      <div className={trafficClass.axis}>
        <span className={trafficClass.readout}>
          {shown
            ? time(shown.at)
            : window
              ? inBrowser && `${time(window.from)} to ${time(window.to)}`
              : count > 0
                ? time(buckets[0]!.at)
                : ""}
          {shown && window ? ` ${bucketText(shown)}` : ""}
        </span>
        {window ? (
          <Button
            variant="ghost"
            size="text"
            onClick={() => onWindowChange?.(null)}
          >
            {live ? "Back to live" : "Show all of it"}
          </Button>
        ) : shown ? (
          <span className={trafficClass.readout}>{bucketText(shown)}</span>
        ) : (
          <>
            {onWindowChange && count > 0 ? <span>Drag to zoom in</span> : null}
            <span>
              {live
                ? "now"
                : count > 0
                  ? time(buckets.at(-1)!.at + bucketMs)
                  : ""}
            </span>
          </>
        )}
      </div>
    </section>
  );
}
