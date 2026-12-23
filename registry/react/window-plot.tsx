"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import { DENSE, MANY, plotClass } from "../core/chart-styles";
import { formatMoment } from "../core/format";
import { cx } from "../core/styles";
import {
  EDGE_LABEL,
  edgeText,
  followPlot,
  placeIn,
  readWindow,
  type ChosenWindow,
  type PlotGesture,
  type PlotInput,
  type PlotState,
  type TimeBucket,
  type WindowEdge,
} from "../core/window";
import { hatched } from "./textures";
import { useInBrowser } from "./use-now";

/** What a chart over time shows, and what somebody does with it. */
export function useWindowPlot<Bucket extends TimeBucket>({
  buckets: latest,
  bucketMs,
  window,
  onWindowChange,
  gone,
}: {
  buckets: readonly Bucket[];
  bucketMs: number;
  window: ChosenWindow | null;
  onWindowChange: ((window: ChosenWindow | null) => void) | undefined;
  /** The bars are not in the page, while they load or could not. */
  gone: boolean;
}) {
  const inBrowser = useInBrowser();
  const plot = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<number | null>(null);
  const [pressed, setPressed] = useState<readonly Bucket[] | null>(null);
  // Without the bars, nothing says that the press or the pointer is gone.
  if ((pressed || active !== null) && gone) {
    setPressed(null);
    setActive(null);
  }
  const drag = useRef<PlotState<Bucket>["drag"]>(null);
  const buckets = pressed ?? latest;
  const view = readWindow(buckets, bucketMs, window);

  /** True when it was something. */
  const follow = (input: PlotInput): boolean => {
    const next = followPlot(
      // Bars that went away took the press with them, and nobody said it ended.
      { active, pressed, drag: pressed ? drag.current : null },
      input,
      { buckets: latest, bucketMs, window },
    );
    if (!next) return false;
    drag.current = next.state.drag;
    setPressed(next.state.pressed);
    setActive(next.state.active);
    if (next.asked !== undefined) onWindowChange?.(next.asked);
    return true;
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

  return {
    plot,
    buckets,
    bucketMs,
    window,
    view,
    pressed: pressed !== null,
    active,
    /** The bucket to read out. While somebody draws a window, its own times matter and not one bucket. */
    shown: active === null || (pressed && window) ? undefined : buckets[active],
    /** A moment on this chart, or nothing until a browser says what time it is there. */
    time: (at: number) => (inBrowser ? formatMoment(at, view.axisMs) : ""),
    canChoose: onWindowChange !== undefined,
    follow,
    clear() {
      cleared.current = true;
      onWindowChange?.(null);
    },
  };
}

/** The bars of a chart over time, and the window in them. */
export function WindowPlot<Bucket extends TimeBucket>({
  chart,
  stack,
  top,
  textOf,
  empty,
  className,
}: {
  chart: ReturnType<typeof useWindowPlot<Bucket>>;
  /** The counts to draw from the top of a bar to its foot, each with its classes. */
  stack: ReadonlyArray<readonly [count: keyof Bucket & string, bar: string]>;
  /** The count that is as high as the chart. */
  top: number;
  /** A bucket in words. */
  textOf: (bucket: Bucket) => string;
  /** What to say when there is nothing to draw. */
  empty: string | null;
  className?: string | undefined;
}) {
  const { plot, buckets, bucketMs, window, view, active, canChoose, follow } =
    chart;
  const { count, start, end } = view;

  const point = (event: PointerEvent) => {
    if (count === 0) return;
    const type = event.type.replace("pointer", "") as PlotGesture["type"];
    const mouse = event.pointerType === "mouse";
    if (type === "down") {
      if (!canChoose || event.button !== 0) return;
      plot.current!.setPointerCapture(event.pointerId);
    }
    if (type === "up" && !mouse) {
      // Now, and not after the tap, when it would put the readout away again.
      plot.current!.querySelector<HTMLElement>(":focus")?.blur();
    }
    const { edge } = (event.target as HTMLElement).dataset;
    const box = plot.current!.getBoundingClientRect();
    follow({
      type,
      at: placeIn(box, event.clientX, count),
      mouse,
      edge: (edge as WindowEdge | undefined) ?? null,
    });
  };
  const steer = (edge: WindowEdge) => (event: KeyboardEvent) => {
    // Alt and Left is the way back in the browser.
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (follow({ type: "key", edge, key: event.key })) event.preventDefault();
  };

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
        aria-valuetext={edgeText(
          edge,
          buckets,
          bucketMs,
          view,
          chart.time,
          textOf,
        )}
        data-edge={edge}
        data-idle={window === null || view.outside || undefined}
        className={plotClass.thumb}
        style={{ left: `${(at / count) * 100}%` }}
        onKeyDown={steer(edge)}
        onFocus={(event) =>
          event.currentTarget.matches(":focus-visible") &&
          follow({ type: "focus", edge })
        }
        onBlur={() => follow({ type: "blur" })}
      />
    );
  };

  return (
    <div
      ref={plot}
      className={cx(plotClass.root, !canChoose && plotClass.still, className)}
      onPointerDown={point}
      onPointerMove={point}
      onPointerUp={point}
      onPointerCancel={point}
      onPointerLeave={point}
    >
      <div
        className={plotClass.bars}
        data-dense={count > DENSE || undefined}
        data-many={(count > MANY && count <= DENSE) || undefined}
      >
        {buckets.map((bucket, index) => (
          <div
            key={bucket.at}
            aria-hidden="true"
            className={plotClass.column}
            data-active={index === active || undefined}
            data-out={index < start || index >= end || undefined}
          >
            {bucket.missing ? (
              <i className={plotClass.noData} style={hatched} />
            ) : null}
            {stack.map(([name, bar]) => {
              const value = Number(bucket[name]);
              return value > 0 ? (
                <i
                  key={name}
                  className={cx(plotClass.bar, bar)}
                  style={{ height: `${(value / top) * 100}%` }}
                />
              ) : null;
            })}
          </div>
        ))}
      </div>
      {empty ? <p className={plotClass.empty}>{empty}</p> : null}
      {window && end > start ? (
        <div
          className={plotClass.window}
          style={{
            left: `${(start / count) * 100}%`,
            width: `${((end - start) / count) * 100}%`,
          }}
        />
      ) : null}
      {canChoose && count > 0 ? (
        <>
          {thumb("start")}
          {thumb("end")}
        </>
      ) : null}
    </div>
  );
}
