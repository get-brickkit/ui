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
  type WaterfallTickData,
} from "@ui-sdk/react/waterfall";
import { ChevronRight, CircleX, Unlink } from "lucide-react";
import { useMemo, useState, type CSSProperties } from "react";
import { ditherMaskStyle } from "@/lib/dither";
import { formatLatency, plural, revealHidden } from "../core/format";
import {
  barPlace,
  barText,
  branchesOf,
  CUT_TEXT,
  nestSpans,
  rowsFor,
  SPAN_LABEL,
  timeSpans,
  type SpanKind,
  type SpanNode,
  type SpanTime,
  type TraceSpan,
} from "../core/spans";
import { cx, panelHead, SOLID_FAINT } from "../core/styles";
import {
  SPAN_FAILED,
  SPAN_FILL,
  SPANS_AT_ONCE,
  waterfallClass,
} from "../core/waterfall-styles";
import { Button } from "./button";
import { Notice } from "./notice";
import { ArgumentList, TextBlock } from "./text-block";
import { useNow } from "./use-now";

export type TraceWaterfallProps = {
  /** The spans of one request, in any order. */
  spans: readonly TraceSpan[];
  /** What the trace is of: `POST /api/orders`. */
  label?: string | undefined;
  /** The span that starts open. */
  defaultSpanId?: string | null | undefined;
  /** The time to measure running spans against, in place of the clock. For tests and still pictures. */
  now?: number | undefined;
  /** Shows a placeholder while the spans load. */
  loading?: boolean | undefined;
  /** Says why the spans could not be loaded. */
  error?: string | null | undefined;
  /** Adds a button to load them again. */
  onRetry?: (() => void) | undefined;
  /** Classes for the outer box, for its size or to take its frame away. */
  className?: string | undefined;
};

const LEGEND: readonly SpanKind[] = ["db", "fetch", "job"];
const waiting = ditherMaskStyle(0.36, { matrix: "bayer8" });

/** One request's spans on one time axis. */
export function TraceWaterfall({
  spans,
  label,
  defaultSpanId = null,
  now: fixedNow,
  loading = false,
  error,
  onRetry,
  className,
}: TraceWaterfallProps) {
  const [open, setOpen] = useState(defaultSpanId);
  const [closed, setClosed] = useState<readonly string[]>([]);
  const [limit, setLimit] = useState(SPANS_AT_ONCE);
  const now = useNow(
    spans.some((span) => span.durationMs === null),
    fixedNow,
  );
  // None of this changes with the time, so UI SDK does not index it again.
  const tree = useMemo(() => nestSpans(spans), [spans]);
  const branches = useMemo(() => branchesOf(tree), [tree]);
  const expanded = useMemo(
    () => branches.filter((id) => !closed.includes(id)),
    [branches, closed],
  );
  const rows = useMemo(
    () => visibleWaterfallRows(tree.roots, expanded),
    [tree, expanded],
  );
  const { times, duration } = useMemo(() => timeSpans(tree, now), [tree, now]);
  const drawn = rowsFor(tree, limit, defaultSpanId);

  return (
    <section
      className={cx(waterfallClass.root, className)}
      data-brick="trace-waterfall"
      aria-label="Trace"
    >
      <header className={panelHead.root}>
        <h2 className={panelHead.title}>
          Trace{" "}
          {label ? (
            <span className={waterfallClass.label}>{revealHidden(label)}</span>
          ) : null}
        </h2>
        <div className={waterfallClass.legend}>
          {LEGEND.map((kind) => (
            <span key={kind} className={waterfallClass.legendItem}>
              <i
                aria-hidden="true"
                className={cx(waterfallClass.swatch, SPAN_FILL[kind])}
              />
              {SPAN_LABEL[kind]}
            </span>
          ))}
          <span className={waterfallClass.legendItem}>
            <i
              aria-hidden="true"
              className={waterfallClass.swatchWaiting}
              style={waiting}
            />
            Waiting
          </span>
        </div>
      </header>
      {error ? (
        <Notice
          alert
          title="Could not load the trace"
          text={error}
          action={onRetry ? <Button onClick={onRetry}>Try again</Button> : null}
        />
      ) : loading ? (
        <Placeholder />
      ) : rows.length === 0 ? (
        <Notice
          title="No spans"
          text="Nothing was recorded for this request."
        />
      ) : (
        <>
          <Waterfall
            aria-label="Spans"
            aria-rowcount={rows.length + 1}
            className={waterfallClass.tree}
            items={tree.roots}
            range={[0, Math.max(duration, 0.001)]}
            format={formatLatency}
            value={open}
            onValueChange={setOpen}
            expanded={expanded}
            onExpandedChange={(next) =>
              setClosed(branches.filter((id) => !next.includes(id)))
            }
            onHighlight={(_, { index }) =>
              index >= drawn && setLimit(index + SPANS_AT_ONCE)
            }
          >
            <WaterfallHeaderRow className={waterfallClass.head}>
              <WaterfallColumnHeader className={waterfallClass.headName}>
                Span
              </WaterfallColumnHeader>
              <WaterfallColumnHeader className={waterfallClass.headTime}>
                <span className="sr-only">Timeline</span>
                <WaterfallAxis maxTicks={6} className={waterfallClass.axis}>
                  {({ ticks }: { ticks: WaterfallTickData[] }) =>
                    ticks.map((tick) => (
                      <span
                        key={tick.time}
                        className={waterfallClass.tick}
                        style={{ insetInlineStart: `${tick.position}%` }}
                      >
                        {tick.label}
                      </span>
                    ))
                  }
                </WaterfallAxis>
              </WaterfallColumnHeader>
              <WaterfallColumnHeader className="sr-only">
                Duration
              </WaterfallColumnHeader>
            </WaterfallHeaderRow>
            {rows.slice(0, drawn).map(({ item, index }) => (
              <SpanRow
                key={item.value}
                node={item as SpanNode}
                time={times.get(item.value)!}
                whole={duration}
                index={index}
                open={open === item.value}
                onClose={() => setOpen(null)}
              />
            ))}
          </Waterfall>
          {rows.length > drawn ? (
            <div className="flex justify-center border-t border-border p-2">
              <Button onClick={() => setLimit(drawn + SPANS_AT_ONCE)}>
                {`Show more of the ${plural(rows.length - drawn, "span")} left`}
              </Button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

function SpanRow({
  node,
  time,
  whole,
  index,
  open,
  onClose,
}: {
  node: SpanNode;
  time: SpanTime;
  /** How long the whole trace is. */
  whole: number;
  index: number;
  open: boolean;
  onClose: () => void;
}) {
  const { span, cut } = node;
  const running = span.durationMs === null;
  const fill = span.error ? SPAN_FAILED : SPAN_FILL[span.kind];
  // The waterfall opens a row. Pressing it once more closes it.
  const again = (target: EventTarget) => {
    const toggle = (target as Element).closest(
      '[data-slot="waterfall-indicator"]',
    );
    if (open && !toggle) onClose();
  };
  return (
    <>
      <WaterfallRow
        value={span.id}
        aria-rowindex={index + 2}
        className={waterfallClass.row}
        onClick={(event) => again(event.target)}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") again(event.target);
          if (event.key === "Escape" && open) onClose();
        }}
      >
        <WaterfallRowHeader className={waterfallClass.name}>
          {node.children ? (
            <WaterfallIndicator className={waterfallClass.indicator}>
              <ChevronRight aria-hidden="true" />
            </WaterfallIndicator>
          ) : (
            <span aria-hidden="true" className={waterfallClass.leaf} />
          )}
          <span className={waterfallClass.text} title={revealHidden(span.name)}>
            {revealHidden(span.name) || span.id}
          </span>
          {span.error ? (
            <span
              className={cx(waterfallClass.mark, "text-destructive")}
              title="Failed"
            >
              <CircleX aria-hidden="true" />
              <span className="sr-only">Failed</span>
            </span>
          ) : null}
          {cut ? (
            <span
              className={cx(waterfallClass.mark, "text-brick-waiting")}
              title={CUT_TEXT[cut].title}
            >
              <Unlink aria-hidden="true" />
              <span className="sr-only">{CUT_TEXT[cut].says}</span>
            </span>
          ) : null}
        </WaterfallRowHeader>
        <WaterfallBar
          aria-label={barText(node, time)}
          className={waterfallClass.bar}
        >
          <span
            className={cx(
              waterfallClass.fill,
              running && waterfallClass.running,
            )}
            style={barPlace(time, whole) as CSSProperties}
          >
            {time.parts.map((part) => (
              <i
                key={part.from}
                className={cx(
                  waterfallClass.part,
                  fill,
                  part.waiting && SOLID_FAINT,
                )}
                style={{
                  insetInlineStart: `${part.from * 100}%`,
                  width: `${(part.to - part.from) * 100}%`,
                  ...(part.waiting ? waiting : {}),
                }}
              />
            ))}
          </span>
        </WaterfallBar>
        <WaterfallCell className={waterfallClass.took}>
          {formatLatency(time.duration)}
          {running ? <span className="sr-only"> so far</span> : null}
        </WaterfallCell>
      </WaterfallRow>
      {open ? (
        <div role="row">
          <div role="gridcell" aria-colspan={3}>
            <Details node={node} time={time} onClose={onClose} />
          </div>
        </div>
      ) : null}
    </>
  );
}

function Details({
  node: { span, cut },
  time: { start, duration },
  onClose,
}: {
  node: SpanNode;
  time: SpanTime;
  onClose: () => void;
}) {
  return (
    <div className={waterfallClass.details}>
      <div className={waterfallClass.facts}>
        <span>{SPAN_LABEL[span.kind]}</span>
        <span>{`Starts at +${formatLatency(start)}`}</span>
        <span>
          {`${span.durationMs === null ? "Still running after" : "Takes"} ${formatLatency(duration)}`}
        </span>
        <Button
          variant="ghost"
          size="text"
          className="ml-auto"
          onClick={(event) => {
            // This button goes away, so the focus goes back to the span.
            const row = event.currentTarget.closest("[role=row]");
            const span = row?.previousElementSibling as HTMLElement | null;
            span?.focus({ preventScroll: true });
            onClose();
          }}
        >
          Hide
        </Button>
      </div>
      {cut ? (
        <p className="text-muted-foreground">
          {`${CUT_TEXT[cut].title}: ${revealHidden(span.parentId ?? "")}`}
        </p>
      ) : null}
      {span.error ? (
        <div className={waterfallClass.error}>
          <p className={waterfallClass.errorName}>
            {revealHidden(span.error.name ?? "Failed")}
          </p>
          <p className={waterfallClass.errorText}>
            {revealHidden(span.error.message)}
          </p>
        </div>
      ) : null}
      {span.error?.stack ? (
        <TextBlock title="Stack" tone="error" text={span.error.stack} />
      ) : null}
      {Object.keys(span.attributes ?? {}).length > 0 ? (
        <ArgumentList title="Attributes" value={span.attributes} />
      ) : null}
    </div>
  );
}

const WIDTHS = [
  "ms-0 w-full",
  "ms-[4%] w-11/12",
  "ms-[10%] w-1/4",
  "ms-[40%] w-1/2",
];

function Placeholder() {
  return (
    <div role="status" className="mt-9.5">
      <span className="sr-only">Loading the trace</span>
      {WIDTHS.map((width) => (
        <div
          key={width}
          className="flex h-8 items-center border-t border-border"
        >
          <span className={cx(waterfallClass.loading, width)} />
        </div>
      ))}
    </div>
  );
}
