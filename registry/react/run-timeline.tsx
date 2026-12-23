"use client";

import {
  visibleWaterfallRows,
  Waterfall,
  WaterfallAxis,
  WaterfallBar,
  WaterfallCell,
  WaterfallColumnHeader,
  WaterfallHeaderRow,
  WaterfallIndicator,
  WaterfallRow,
  WaterfallRowHeader,
  WaterfallTick,
} from "@ui-sdk/react/waterfall";
import { ChevronRight } from "lucide-react";
import { memo, useMemo, useState } from "react";
import { formatDuration, revealHidden } from "../core/format";
import { isRunOver, type RunState } from "../core/run-state";
import { cx } from "../core/styles";
import {
  fillClass,
  LEGEND,
  segmentClass,
  timelineClass,
} from "../core/timeline-styles";
import {
  barLabel,
  branchValues,
  createTimeline,
  indexRows,
  segmentKinds,
  segmentStyle,
  type Timeline as Layout,
  type TimelineRow,
} from "../core/timeline";
import { Button } from "./button";
import { Loading, Notice } from "./notice";
import { Status } from "./status";
import { useNow } from "./use-now";

export type RunTimelineProps = {
  /** Null while it loads. */
  run: RunState | null;
  /** The selected row, as `tool:<callId>` or `message:<messageId>`. */
  value?: string | null | undefined;
  /** Runs when somebody selects a row. */
  onValueChange?: ((value: string | null) => void) | undefined;
  /** Says why the run could not be loaded. */
  error?: string | null | undefined;
  /** Adds a button to load it again. */
  onRetry?: (() => void) | undefined;
  /** Keeps the selected title on one line, when you show it in full elsewhere. */
  clipSelected?: boolean | undefined;
  /** Replaces the clock, for tests and still previews. */
  now?: number | undefined;
};

/**
 * A key for what belongs to one run, so another run starts afresh. It stays
 * while the run is null, so the same run can load again.
 */
export function useRunKey(run: RunState | null): string | undefined {
  const [last, setLast] = useState(run?.runId);
  if (run && run.runId !== last) setLast(run.runId);
  return run?.runId ?? last;
}

/** A run as rows on one time axis, with tool calls and their retries nested. */
export function RunTimeline(props: RunTimelineProps) {
  return <Timeline key={useRunKey(props.run)} {...props} />;
}

function Timeline({
  run,
  value,
  onValueChange,
  error,
  onRetry,
  clipSelected = false,
  now: fixedNow,
}: RunTimelineProps) {
  const now = useNow(run !== null && !isRunOver(run), fixedNow);
  const [layOut] = useState(createTimeline);
  const timeline = useMemo(
    () => (run ? layOut(run, now) : null),
    [run, now, layOut],
  );
  // Rows start open, so only the closed ones are kept.
  const [closed, setClosed] = useState<ReadonlySet<string>>(new Set());

  if (error) {
    return (
      <Notice
        alert
        title="Could not load the run"
        text={error}
        action={onRetry ? <Button onClick={onRetry}>Try again</Button> : null}
      />
    );
  }
  if (!timeline || !run) return <Loading label="Loading the run" rows={5} />;
  if (timeline.rows.length === 0) {
    return (
      <Notice
        title="No steps yet"
        text={
          isRunOver(run)
            ? "This run ended before its first step."
            : "Steps show up here as the run takes them."
        }
      />
    );
  }

  const branches = branchValues(timeline.rows);
  const expanded = branches.filter((branch) => !closed.has(branch));
  const rows = visibleWaterfallRows(timeline.tree, expanded);
  const kinds = segmentKinds(timeline.rows);
  const index = indexRows(timeline.rows);
  return (
    <div data-brick="run-timeline" className={timelineClass.root}>
      <Waterfall
        aria-label="Run timeline"
        className={timelineClass.grid}
        items={timeline.tree}
        range={timeline.range}
        locale="en"
        format={formatDuration}
        expanded={expanded}
        onExpandedChange={(open) =>
          setClosed(
            new Set(branches.filter((branch) => !open.includes(branch))),
          )
        }
        {...(value === undefined ? {} : { value })}
        {...(onValueChange ? { onValueChange } : {})}
      >
        <WaterfallHeaderRow className={timelineClass.head}>
          <WaterfallColumnHeader className={timelineClass.columnHeader}>
            Step
          </WaterfallColumnHeader>
          <WaterfallColumnHeader className={timelineClass.axisHeader}>
            <span className="sr-only">Timeline</span>
            <WaterfallAxis maxTicks={4}>
              {({ ticks }) =>
                ticks.map((tick) => (
                  <WaterfallTick
                    key={tick.time}
                    time={tick.time}
                    className={timelineClass.tick}
                  >
                    {tick.label}
                  </WaterfallTick>
                ))
              }
            </WaterfallAxis>
          </WaterfallColumnHeader>
          <WaterfallColumnHeader className={timelineClass.durationHeader}>
            Time
          </WaterfallColumnHeader>
        </WaterfallHeaderRow>
        {rows.map(({ item }) => (
          <Row
            key={item.value}
            row={index.get(item.value)!}
            range={timeline.range}
            clipSelected={clipSelected}
          />
        ))}
      </Waterfall>
      <div className={timelineClass.legend} aria-hidden="true">
        {LEGEND.filter(([kind]) => kinds.has(kind)).map(([kind, label]) => (
          <span key={kind} className={timelineClass.legendItem}>
            <span className={cx(timelineClass.swatch, fillClass(kind))} />
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Drawn again only when its own row or the scale changes. */
const Row = memo(function Row({
  row,
  range,
  clipSelected,
}: {
  row: TimelineRow;
  range: Layout["range"];
  clipSelected: boolean;
}) {
  const label = revealHidden(row.label);
  return (
    <WaterfallRow value={row.value} className={timelineClass.row}>
      <WaterfallRowHeader className={timelineClass.name}>
        {row.children ? (
          <WaterfallIndicator className={timelineClass.toggle}>
            <ChevronRight aria-hidden="true" />
          </WaterfallIndicator>
        ) : (
          <span className={timelineClass.toggleSpace} />
        )}
        <Status tone={row.status.tone} label={row.status.label} iconOnly />
        <span
          dir="auto"
          className={cx(
            timelineClass.label,
            !clipSelected && timelineClass.wholeLabel,
          )}
          title={label}
        >
          {label}
        </span>
      </WaterfallRowHeader>
      <WaterfallBar aria-label={barLabel(row)} className={timelineClass.bar}>
        {row.segments.map((segment, index) => {
          const { left, width, fill } = segmentStyle(segment, range);
          return (
            <span
              key={index}
              aria-hidden="true"
              data-segment={segment.kind}
              className={segmentClass.track}
              style={{ left, width }}
            >
              <span
                className={segmentClass.fill(segment)}
                style={fill === null ? undefined : { transform: fill }}
              />
            </span>
          );
        })}
      </WaterfallBar>
      <WaterfallCell className={timelineClass.duration}>
        {formatDuration(row.duration)}
      </WaterfallCell>
    </WaterfallRow>
  );
});
