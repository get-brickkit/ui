"use client";

import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { fillStyle } from "@/lib/dither";
import { formatMoment } from "../core/format";
import {
  bucketText,
  OUTCOME_LABEL,
  windowOf,
  type Outcome,
  type ChosenWindow,
  type TrafficBucket,
} from "../core/requests";
import { cx, panelHead } from "../core/styles";
import {
  bucketAt,
  DENSE,
  EDGE_LABEL,
  edgeText,
  isOther,
  legendOf,
  moveDrag,
  moveEdge,
  placeIn,
  readTraffic,
  STACK,
  startDrag,
  tapped,
  type WindowDrag,
  type WindowEdge,
} from "../core/traffic";
import { OUTCOME_BAR, trafficClass } from "../core/traffic-styles";
import { Button } from "./button";
import { Notice } from "./notice";
import { useInBrowser } from "./use-now";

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
  const inBrowser = useInBrowser();
  const plot = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number | null>(null);
  // The buckets that were there when the press began. They stay until it ends.
  const [pressed, setPressed] = useState<typeof latest | null>(null);
  // Without the bars, nothing says that the press or the pointer is gone.
  if ((pressed || active !== null) && (loading || error)) {
    setPressed(null);
    setActive(null);
  }
  const buckets = pressed ?? latest;
  const drag = useRef<WindowDrag | null>(null);
  // Bars that went away took the press with them, and nobody said it ended.
  const held = () => (pressed ? drag.current : null);

  const traffic = readTraffic(buckets, bucketMs, window);
  const { count, axisMs, first, start, end, outside } = traffic;
  const time = (at: number) => (inBrowser ? formatMoment(at, axisMs) : "");

  const choose = ([from, to]: [number, number]) => {
    const next = windowOf(buckets, bucketMs, from, to);
    if (isOther(next, window)) onWindowChange?.(next);
  };

  const placeOf = (event: PointerEvent) =>
    placeIn(plot.current!.getBoundingClientRect(), event.clientX, count);
  const press = (event: PointerEvent<HTMLDivElement>) => {
    if (!onWindowChange || count === 0 || event.button !== 0) return;
    const { edge } = (event.target as HTMLElement).dataset;
    drag.current = startDrag(
      placeOf(event),
      (edge as WindowEdge | undefined) ?? null,
      traffic,
      window,
    );
    setPressed(latest);
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent) => {
    if (count === 0) return;
    const at = placeOf(event);
    const hold = held();
    if (event.pointerType === "mouse" || hold) setActive(bucketAt(at, count));
    if (!hold) return;
    const moved = moveDrag(hold, at);
    drag.current = moved.drag;
    if (moved.chosen) choose(moved.chosen);
  };
  const release = (event: PointerEvent) => {
    const hold = held();
    drag.current = null;
    setPressed(null);
    if (event.pointerType === "mouse" || count === 0) return;
    // Now, and not after the tap, when it would put the readout away again.
    plot.current?.querySelector<HTMLElement>(":focus")?.blur();
    setActive(tapped(hold, bucketAt(placeOf(event), count), active));
  };
  const cancel = () => {
    // The finger went on to scroll the page.
    const hold = held();
    drag.current = null;
    setPressed(null);
    setActive(null);
    if (hold?.moved) onWindowChange?.(hold.before);
  };

  const steer = (edge: WindowEdge) => (event: KeyboardEvent) => {
    // Alt and Left is the way back in the browser.
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const moved = moveEdge(event.key, edge, traffic);
    if (moved) {
      choose(moved.chosen);
      setActive(moved.active);
    } else if (event.key === "Escape" && window) onWindowChange?.(null);
    else return;
    event.preventDefault();
  };

  // The button that clears the window goes away with it, and the focus would too.
  const cleared = useRef(false);
  useEffect(() => {
    if (cleared.current && window === null) {
      plot.current
        ?.querySelector<HTMLElement>("[data-edge=end]")
        ?.focus({ preventScroll: true });
    }
    cleared.current = false;
  }, [window]);
  const clear = () => {
    cleared.current = true;
    onWindowChange?.(null);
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
      <div className={trafficClass.legend}>{legendOf(buckets).map(legend)}</div>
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
            <span className={trafficClass.plotLoading} />
          </div>
          <div className={trafficClass.axis} />
        </div>
      </section>
    );
  }

  // While somebody draws a window, its own times matter and not one bucket.
  const shown =
    active === null || (pressed && window) ? undefined : buckets[active];
  const thumb = (edge: WindowEdge) => {
    const at = edge === "start" ? start : end;
    return (
      <div
        role="slider"
        tabIndex={0}
        aria-label={EDGE_LABEL[edge]}
        aria-valuemin={0}
        aria-valuemax={count}
        aria-valuenow={at}
        aria-valuetext={edgeText(edge, buckets, bucketMs, traffic, time)}
        data-edge={edge}
        data-idle={window === null || outside || undefined}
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
      <p
        className={trafficClass.total}
        // A long number gets smaller, so it stays on one line.
        style={{ "--length": traffic.total.length } as CSSProperties}
      >
        {traffic.total}{" "}
        <span className={trafficClass.caption}>{traffic.caption}</span>
      </p>
      <div
        ref={plot}
        className={cx(trafficClass.plot, !onWindowChange && "cursor-default")}
        onPointerDown={press}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={cancel}
        onPointerLeave={(event) =>
          event.pointerType === "mouse" && !held() && setActive(null)
        }
      >
        <div
          className={trafficClass.bars}
          data-dense={count > DENSE || undefined}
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
                    style={{
                      height: `${(bucket[outcome] / traffic.top) * 100}%`,
                    }}
                  />
                ) : null,
              )}
            </div>
          ))}
        </div>
        {traffic.empty ? (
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
              ? inBrowser &&
                `${time(window.from)} to ${time(window.to)}${live ? ", held" : ""}`
              : count > 0
                ? time(first)
                : ""}
          {shown && window ? ` ${bucketText(shown)}` : ""}
        </span>
        {window ? (
          <Button variant="ghost" size="text" onClick={clear}>
            {live ? "Back to live" : "Show all of it"}
          </Button>
        ) : shown ? (
          <span className={trafficClass.readout}>{bucketText(shown)}</span>
        ) : (
          <>
            {onWindowChange && count > 0 ? <span>Drag to zoom in</span> : null}
            <span>
              {live && !pressed ? "now" : count > 0 ? time(traffic.last) : ""}
            </span>
          </>
        )}
      </div>
    </section>
  );
}
