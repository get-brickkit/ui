"use client";

import { LoaderCircle } from "lucide-react";
import {
  memo,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
} from "react";
import {
  formatClock,
  formatCount,
  formatDate,
  formatElapsed,
  formatLatency,
  revealHidden,
} from "../core/format";
import {
  drawnRows,
  NOT_READING,
  readList,
  rowForKey,
  rowId,
  scrollToRow,
  viewOf,
  type Reading,
} from "../core/long-list";
import {
  DATED,
  isSameList,
  LEFT_TEXT,
  listRows,
  logScale,
  type HeldList,
} from "../core/request-log";
import { logClass, ROW_HEIGHT, SIZES } from "../core/request-log-styles";
import {
  OUTCOME_TONE,
  outcomeOf,
  sortRequests,
  SORTS,
  statusText,
  type ApiRequest,
  type RequestSort,
} from "../core/requests";
import { cx, panelHead, SPIN, TONE_TEXT } from "../core/styles";
import { Button } from "./button";
import { Segmented } from "./choice";
import { Notice } from "./notice";
import { useInBrowser, useNow } from "./use-now";

export type RequestLogProps = {
  /** The requests to list, in any order. `filterRequests` picks them. */
  requests: readonly ApiRequest[];
  /** How many there are without the filters, to say "99 of 344". */
  total?: number | undefined;
  /** What comes first. */
  sort: RequestSort;
  /** Runs when somebody chooses another order. */
  onSortChange: (sort: RequestSort) => void;
  /** The request that is chosen. */
  selectedId?: string | null | undefined;
  /** Runs when somebody chooses a request, with a press or with the arrow keys. Without it the list only scrolls. */
  onSelect?: ((id: string) => void) | undefined;
  /** Pass your filters here. When they change, a list that holds still shows the new result at once. */
  resetKey?: unknown;
  /** Adds a button to take the filters away. Leave it out when there are none. */
  onClearFilters?: (() => void) | undefined;
  /** From this duration on, in milliseconds, a request is drawn as slow. */
  slowMs?: number | undefined;
  /** Shows a placeholder while the requests load. */
  loading?: boolean | undefined;
  /** Says why the requests could not be loaded. Requests you still pass stay in view. */
  error?: string | null | undefined;
  /** Adds a button to load them again. */
  onRetry?: (() => void) | undefined;
  /** The time to measure running requests against, in place of the clock. For tests and still pictures. */
  now?: number | undefined;
  /** Classes for the outer box, for its size or to take its frame away. */
  className?: string | undefined;
};

/** A live list of requests that does not move while somebody is in it. */
export function RequestLog({
  requests,
  total,
  sort,
  onSortChange,
  selectedId = null,
  onSelect,
  resetKey,
  onClearFilters,
  slowMs = 600,
  loading = false,
  error,
  onRetry,
  now,
  className,
}: RequestLogProps) {
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const inBrowser = useInBrowser();
  const [was, setReading] = useState<Reading<HeldList>>(NOT_READING);
  const note = (change: Partial<Reading<HeldList>>) =>
    setReading((now) => ({ ...now, ...change }));

  const latest = useMemo(() => sortRequests(requests, sort), [requests, sort]);

  const reading = readList(was, { list: latest, sort, resetKey }, isSameList);
  if (reading !== was) setReading(reading);
  const { view } = reading;
  const held = reading.held?.list ?? null;
  const { rows, fresh, left } = useMemo(
    () => listRows(latest, held),
    [latest, held],
  );
  const { longest, dated } = useMemo(() => logScale(rows), [rows]);

  const empty = rows.length === 0;
  useEffect(() => {
    const box = list.current;
    if (!box) return;
    const measure = () =>
      setReading((now) => {
        const place = { top: box.scrollTop, height: box.clientHeight };
        const next = viewOf(place, now.view, SIZES);
        return next === now.view ? now : { ...now, view: next };
      });
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    box.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      box.removeEventListener("scroll", measure);
    };
  }, [empty]);

  const showNew = () => {
    note({ held: { list: latest, sort, resetKey } });
    list.current?.scrollTo({ top: 0 });
    // The button goes away, and the focus would go with it.
    list.current?.focus({ preventScroll: true });
  };

  const clear = () => {
    onClearFilters?.();
    // This button goes away too.
    title.current?.focus({ preventScroll: true });
  };

  const step = (event: KeyboardEvent) => {
    // Without a choice to make, the keys scroll the list as they always do.
    if (!onSelect || event.metaKey || event.altKey || event.ctrlKey) return;
    const at = rows.findIndex((each) => each.id === selectedId);
    const index = rowForKey(event.key, at, rows.length, view);
    if (index === null) return;
    event.preventDefault();
    note({ keyboard: true });
    onSelect(rows[index]!.id);
    const box = list.current!;
    const place = { top: box.scrollTop, height: box.clientHeight };
    box.scrollTop = scrollToRow(index, place, SIZES);
  };

  const [start, end] = drawnRows(view, rows.length);
  const drawn = rows.slice(start, end);
  const selectedDrawn = drawn.some((each) => each.id === selectedId);

  return (
    <section
      className={cx(logClass.root, className)}
      data-brick="request-log"
      aria-label="Request log"
    >
      <header className={cx(panelHead.root, logClass.head)}>
        <h2 ref={title} tabIndex={-1} className={panelHead.title}>
          {"Request log "}
          {error ? (
            <span className={logClass.failed}>
              {rows.length > 0 ? `Not up to date: ${revealHidden(error)}` : ""}
            </span>
          ) : loading ? null : (
            <span className={panelHead.note}>
              {total === undefined
                ? formatCount(rows.length)
                : `${formatCount(rows.length)} of ${formatCount(total)}`}
            </span>
          )}
          {fresh > 0 ? (
            <Button
              variant="ghost"
              size="text"
              className="ml-2"
              aria-label={`Show ${formatCount(fresh)} new`}
              onClick={showNew}
            >
              {`${formatCount(fresh)} new`}
            </Button>
          ) : null}
        </h2>
        {error && onRetry && !empty ? (
          <Button variant="ghost" size="text" onClick={onRetry}>
            Try again
          </Button>
        ) : null}
        {onClearFilters && !empty ? (
          <Button
            variant="ghost"
            size="text"
            className={logClass.clear}
            onClick={clear}
          >
            Clear filters
          </Button>
        ) : null}
        <Segmented
          label="Order"
          value={sort}
          onValueChange={onSortChange}
          options={SORTS}
        />
      </header>
      {empty ? (
        <div className="grid flex-1 place-items-center">
          {error ? (
            <Notice
              alert
              title="Could not load the requests"
              text={error}
              action={
                onRetry ? <Button onClick={onRetry}>Try again</Button> : null
              }
            />
          ) : loading ? (
            <Placeholder />
          ) : onClearFilters ? (
            <Notice
              title="No requests match these filters"
              action={<Button onClick={clear}>Clear filters</Button>}
            />
          ) : (
            <Notice
              title="No requests yet"
              text="Call your API, and the request shows up here."
            />
          )}
        </div>
      ) : (
        <div
          ref={list}
          role="listbox"
          aria-label="Requests"
          tabIndex={0}
          aria-activedescendant={
            selectedDrawn ? rowId(id, selectedId!) : undefined
          }
          style={dated ? (DATED as CSSProperties) : undefined}
          className={logClass.list}
          onKeyDown={step}
          onFocus={(event) =>
            event.currentTarget.matches(":focus-visible") &&
            note({ keyboard: true })
          }
          onBlur={() => note({ keyboard: false })}
          onPointerEnter={(event) =>
            event.pointerType === "mouse" && note({ pointer: true })
          }
          onPointerLeave={() => note({ pointer: false })}
        >
          <div role="presentation" style={{ height: rows.length * ROW_HEIGHT }}>
            <div
              role="presentation"
              style={{ transform: `translateY(${start * ROW_HEIGHT}px)` }}
            >
              {drawn.map((request, index) => (
                <Row
                  now={now}
                  key={request.id}
                  id={rowId(id, request.id)}
                  request={request}
                  left={left.has(request.id)}
                  time={
                    !inBrowser
                      ? ""
                      : dated
                        ? formatDate(request.startedAt)
                        : formatClock(request.startedAt)
                  }
                  place={start + index + 1}
                  of={rows.length}
                  selected={request.id === selectedId}
                  bar={
                    request.durationMs === null
                      ? null
                      : request.durationMs / longest
                  }
                  slow={(request.durationMs ?? 0) >= slowMs}
                  onSelect={onSelect}
                />
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

const Row = memo(function Row({
  id,
  request,
  left,
  time,
  place,
  of,
  selected,
  bar,
  slow,
  now,
  onSelect,
}: {
  id: string;
  request: ApiRequest;
  /** It ran when it left the list. */
  left: boolean;
  time: string;
  place: number;
  of: number;
  selected: boolean;
  /** Its length as a share of the longest, or null while it runs. */
  bar: number | null;
  slow: boolean;
  now: number | undefined;
  onSelect: ((id: string) => void) | undefined;
}) {
  const outcome = left ? null : outcomeOf(request);
  const status = left ? LEFT_TEXT : statusText(request);
  return (
    <div
      role="option"
      id={id}
      aria-selected={selected}
      aria-posinset={place}
      aria-setsize={of}
      className={logClass.row}
      style={{ height: ROW_HEIGHT }}
      data-outcome={outcome ?? undefined}
      onClick={() => onSelect?.(request.id)}
    >
      <span className={logClass.time}>{time}</span>
      <span className={logClass.method}>{revealHidden(request.method)}</span>
      <span
        className={cx(
          logClass.status,
          TONE_TEXT[outcome ? OUTCOME_TONE[outcome] : "muted"],
        )}
      >
        {request.durationMs !== null && request.status !== null ? (
          status
        ) : (
          <span title={status}>
            {outcome === "running" ? (
              <LoaderCircle aria-hidden="true" className={SPIN} />
            ) : (
              <span aria-hidden="true">–</span>
            )}
            <span className="sr-only">{status}</span>
          </span>
        )}
      </span>
      <span className={logClass.route} title={revealHidden(request.route)}>
        {revealHidden(request.route)}
      </span>
      <span
        className={cx(
          logClass.note,
          request.error ? TONE_TEXT.bad : TONE_TEXT.muted,
        )}
      >
        {revealHidden(request.error?.message ?? request.handler ?? "")}
      </span>
      <span className={logClass.took}>
        {bar === null ? null : (
          <i
            aria-hidden="true"
            className={logClass.bar}
            data-slow={slow || undefined}
            style={{ width: `max(2px, ${bar * 2.75}rem)` }}
          />
        )}
        <span className={logClass.duration}>
          {left ? null : request.durationMs === null ? (
            <Elapsed since={request.startedAt} fixedNow={now} />
          ) : (
            formatLatency(request.durationMs)
          )}
        </span>
      </span>
    </div>
  );
});

function Elapsed({
  since,
  fixedNow,
}: {
  since: number;
  fixedNow: number | undefined;
}) {
  const now = useNow(true, fixedNow);
  return now === null ? null : formatElapsed(now - since);
}

const WIDTHS = ["w-3/5", "w-4/5", "w-1/2", "w-2/3"];

function Placeholder() {
  return (
    <div role="status" className="size-full self-start">
      <span className="sr-only">Loading the requests</span>
      {Array.from({ length: 12 }, (_, index) => (
        <div
          key={index}
          className="flex items-center border-b border-border px-4 sm:px-6"
          style={{ height: ROW_HEIGHT }}
        >
          <span
            className={cx(logClass.loading, WIDTHS[index % WIDTHS.length])}
          />
        </div>
      ))}
    </div>
  );
}
