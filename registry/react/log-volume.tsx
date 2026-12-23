"use client";

import type { ReactNode } from "react";
import { plotClass } from "../core/chart-styles";
import {
  LEVEL_BAR,
  LEVEL_SWATCH,
  volumeClass,
} from "../core/log-volume-styles";
import {
  LEVEL_LABEL,
  readVolume,
  toggleLevel,
  type LogBucket,
  type LogLevel,
} from "../core/logs";
import { cx } from "../core/styles";
import type { ChosenWindow } from "../core/window";
import { Button } from "./button";
import { Notice } from "./notice";
import { calmTexture } from "./textures";
import { useWindowPlot, WindowPlot } from "./window-plot";

export type LogVolumeProps = {
  /** The lines of each stretch of time by level, oldest first. `bucketLines` makes them. */
  buckets: readonly LogBucket[];
  /** How long one bucket is, in milliseconds. */
  bucketMs: number;
  /** The levels that are off. Their lines are counted, and not drawn. */
  hidden?: readonly LogLevel[] | undefined;
  /** Runs when somebody turns a level on or off. Without it the levels only count. */
  onHiddenChange?: ((hidden: LogLevel[]) => void) | undefined;
  /** The chosen window, or null for all of the time. Get the buckets for `chartRange`, and the chart holds still while there is one. */
  window?: ChosenWindow | null | undefined;
  /** Runs while somebody chooses a window, and with null when they clear it. Without it the chart only shows. */
  onWindowChange?: ((window: ChosenWindow | null) => void) | undefined;
  /** The last bucket is still filling, so the axis ends with "now". */
  live?: boolean | undefined;
  /** More controls, after the levels. */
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

/** How many lines each level has, over time, and the window of time to look at. */
export function LogVolume({
  buckets: latest,
  bucketMs,
  hidden = [],
  onHiddenChange,
  window = null,
  onWindowChange,
  live = false,
  actions,
  loading = false,
  error,
  onRetry,
  className,
}: LogVolumeProps) {
  const waits = loading || Boolean(error);
  const chart = useWindowPlot({
    buckets: latest,
    bucketMs,
    window,
    onWindowChange,
    gone: waits,
  });
  const { shown, pressed, time } = chart;
  const volume = readVolume(chart.buckets, bucketMs, window, hidden);
  const { count, first, last } = volume;

  return (
    <section
      className={cx(volumeClass.root, className)}
      style={calmTexture}
      data-brick="log-volume"
      aria-label="Lines over time"
    >
      <div className={volumeClass.head}>
        <div role="group" aria-label="Levels" className={volumeClass.levels}>
          {volume.counts.map(({ level, on, count: lines }) => (
            <button
              key={level}
              type="button"
              className={volumeClass.level}
              aria-pressed={on}
              disabled={waits || !onHiddenChange}
              onClick={() => onHiddenChange?.(toggleLevel(hidden, level))}
            >
              <i
                aria-hidden="true"
                className={cx(
                  volumeClass.swatch,
                  on ? LEVEL_SWATCH[level] : volumeClass.off,
                )}
              />
              <b className={volumeClass.count}>{waits ? "–" : lines}</b>{" "}
              {LEVEL_LABEL[level]}
            </button>
          ))}
        </div>
        {actions ? <div className={volumeClass.actions}>{actions}</div> : null}
      </div>
      {error ? (
        <Notice
          alert
          title="Could not count the lines"
          text={error}
          action={onRetry ? <Button onClick={onRetry}>Try again</Button> : null}
        />
      ) : loading ? (
        <div role="status">
          <span className="sr-only">Counting the lines</span>
          <div
            className={cx(plotClass.root, plotClass.still, volumeClass.plot)}
          >
            <span className={plotClass.loading} />
          </div>
          <div className={volumeClass.axis} />
        </div>
      ) : (
        <>
          <WindowPlot
            chart={chart}
            stack={volume.levels.map((level) => [level, LEVEL_BAR[level]])}
            top={volume.top}
            textOf={volume.textOf}
            empty={volume.empty ? "No lines in this time" : null}
            className={volumeClass.plot}
          />
          <div className={volumeClass.axis}>
            <span className={window ? volumeClass.besideWindow : ""}>
              {count > 0 ? time(first) : ""}
            </span>
            <span className={volumeClass.middle}>
              {window ? (
                <>
                  <span>
                    {shown
                      ? `${time(shown.at)}  ${volume.textOf(shown)}`
                      : time(window.from) &&
                        `${time(window.from)} to ${time(window.to)}`}
                  </span>
                  <Button variant="ghost" size="text" onClick={chart.clear}>
                    Show all of it
                  </Button>
                </>
              ) : shown ? (
                `${time(shown.at)}  ${volume.textOf(shown)}`
              ) : onWindowChange && count > 0 ? (
                "Drag to choose a time"
              ) : null}
            </span>
            <span
              className={cx(
                volumeClass.end,
                window && volumeClass.besideWindow,
              )}
            >
              {live && !pressed && !window
                ? "now"
                : count > 0
                  ? time(last)
                  : ""}
            </span>
          </div>
        </>
      )}
    </section>
  );
}
