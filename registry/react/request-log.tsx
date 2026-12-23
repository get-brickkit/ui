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
import { logClass, ROW_HEIGHT } from "../core/request-log-styles";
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
  /** Runs when somebody chooses a request, with a press or with the arrow keys. */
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

/** Rows drawn above and below the ones in view. */
const EXTRA = 8;
/** Bars are drawn against the longest request, and at least against this. */
const SHORTEST_SCALE = 300;

/** Over more than a day, a time needs its date, and the date needs room. */
const DAY = 86_400_000;
const DATED = { "--time": "7.5rem" } as CSSProperties;

/** An id for the page, whatever characters the request's own id has. */
const idOf = (list: string, request: string) =>
  `${list}-${encodeURIComponent(request)}`;

type Held = {
  list: readonly ApiRequest[];
  sort: RequestSort;
  resetKey: unknown;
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
  const inBrowser = useInBrowser();
  // The server does not know the height, so it draws enough for a tall list.
  const [view, setView] = useState({ first: 0, count: 30 });
  const [pointer, setPointer] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const [held, setHeld] = useState<Held | null>(null);

  const latest = useMemo(() => sortRequests(requests, sort), [requests, sort]);

  // Somebody reads here, so a new row must not push the others away.
  const holding = pointer || keyboard || view.first > 0;
  const current =
    held?.sort === sort && Object.is(held.resetKey, resetKey) ? held : null;
  if (holding && !current) setHeld({ list: latest, sort, resetKey });
  if (!holding && held) setHeld(null);

  const heldList = holding ? current?.list : undefined;
  const [rows, fresh] = useMemo(() => {
    if (!heldList) return [latest, 0];
    const known = new Set(heldList.map((each) => each.id));
    const now = new Map(latest.map((each) => [each.id, each]));
    return [
      // A request that finishes does so in its place.
      heldList.map((each) => now.get(each.id) ?? each),
      latest.reduce((count, each) => count + (known.has(each.id) ? 0 : 1), 0),
    ];
  }, [heldList, latest]);
  const longest = useMemo(
    () =>
      rows.reduce(
        (max, each) => Math.max(max, each.durationMs ?? 0),
        SHORTEST_SCALE,
      ),
    [rows],
  );

  const dated = useMemo(() => {
    const times = rows.map((each) => each.startedAt);
    return (
      times.reduce((a, b) => Math.max(a, b), 0) -
        times.reduce((a, b) => Math.min(a, b), Infinity) >
      DAY
    );
  }, [rows]);

  const empty = rows.length === 0;
  useEffect(() => {
    const box = list.current;
    if (!box) return;
    const measure = () =>
      setView((was) => {
        const first = Math.floor(box.scrollTop / ROW_HEIGHT);
        const count = Math.ceil(box.clientHeight / ROW_HEIGHT) + 1;
        return first === was.first && count === was.count
          ? was
          : { first, count };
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
    setHeld({ list: latest, sort, resetKey });
    list.current?.scrollTo({ top: 0 });
  };

  const step = (event: KeyboardEvent) => {
    const page = Math.max(1, view.count - 2);
    const at = rows.findIndex((each) => each.id === selectedId);
    const to: Record<string, number> = {
      ArrowDown: at + 1,
      ArrowUp: at < 0 ? 0 : at - 1,
      PageDown: at + page,
      PageUp: at - page,
      Home: 0,
      End: rows.length - 1,
    };
    const wanted = to[event.key];
    if (wanted === undefined || event.metaKey || event.altKey) return;
    event.preventDefault();
    setKeyboard(true);
    const index = Math.min(rows.length - 1, Math.max(0, wanted));
    onSelect?.(rows[index]!.id);
    const box = list.current!;
    const top = index * ROW_HEIGHT;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (top + ROW_HEIGHT > box.scrollTop + box.clientHeight) {
      box.scrollTop = top + ROW_HEIGHT - box.clientHeight;
    }
  };

  const start = Math.max(
    0,
    Math.min(view.first, rows.length - view.count) - EXTRA,
  );
  const drawn = rows.slice(start, start + view.count + EXTRA * 2);
  const selectedDrawn = drawn.some((each) => each.id === selectedId);

  return (
    <section
      className={cx(logClass.root, className)}
      data-brick="request-log"
      aria-label="Request log"
    >
      <header className={cx(panelHead.root, logClass.head)}>
        <h2 className={panelHead.title}>
          Request log{" "}
          {error ? (
            <span className={logClass.failed}>
              {rows.length > 0 ? `Not up to date: ${error}` : ""}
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
              {formatCount(fresh)} new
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
            onClick={onClearFilters}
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
              action={<Button onClick={onClearFilters}>Clear filters</Button>}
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
            selectedDrawn ? idOf(id, selectedId!) : undefined
          }
          style={dated ? DATED : undefined}
          className={logClass.list}
          onKeyDown={step}
          onFocus={(event) =>
            event.currentTarget.matches(":focus-visible") && setKeyboard(true)
          }
          onBlur={() => setKeyboard(false)}
          onPointerEnter={(event) =>
            event.pointerType === "mouse" && setPointer(true)
          }
          onPointerLeave={() => setPointer(false)}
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
                  id={idOf(id, request.id)}
                  request={request}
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
  const outcome = outcomeOf(request);
  const status = statusText(request);
  return (
    <div
      role="option"
      id={id}
      aria-selected={selected}
      aria-posinset={place}
      aria-setsize={of}
      className={logClass.row}
      style={{ height: ROW_HEIGHT }}
      data-outcome={outcome}
      onClick={() => onSelect?.(request.id)}
    >
      <span className={logClass.time}>{time}</span>
      <span className={logClass.method}>{revealHidden(request.method)}</span>
      <span className={cx(logClass.status, TONE_TEXT[OUTCOME_TONE[outcome]])}>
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
          {request.durationMs === null ? (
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
