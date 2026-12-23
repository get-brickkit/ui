"use client";

import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import {
  formatClock,
  formatCount,
  markWords,
  plural,
  revealHidden,
} from "../core/format";
import {
  fieldText,
  foldLines,
  rowOnClose,
  headingOf,
  linesAround,
  newestFirst,
  rowText,
  shownLine,
  summaryOf,
  wordsIn,
  type LogLine,
  type NearLine,
} from "../core/logs";
import {
  keepFocus,
  keepPlace,
  lineOf,
  measured,
  millisOf,
  momentText,
  NO_GOAL,
  placeRows,
  reachGoal,
  readStream,
  rowsHigh,
  showTop,
  STREAM_AT_REST,
  streamRows,
  topOf,
  watchList,
  type ListGoal,
  type StreamReading,
} from "../core/log-stream";
import { streamClass } from "../core/log-stream-styles";
import { rowForKey } from "../core/long-list";
import { cx, LEVEL_TEXT } from "../core/styles";
import { Button } from "./button";
import { Notice } from "./notice";
import { CopyButton, TextBlock } from "./text-block";
import { useInBrowser } from "./use-now";

export type LogStreamProps = {
  /** The lines to list, in any order. `findLines` and `showLines` pick them. */
  lines: readonly LogLine[];
  /** Every line there is, also those that the search leaves out. An open line shows what came just before and after it. */
  allLines?: readonly LogLine[] | undefined;
  /** Names the log for a screen reader. Two on a page need two names. */
  label?: string | undefined;
  /** The search that picked the lines. Its words are marked. */
  search?: string | undefined;
  /** The line that is open. */
  openId?: string | null | undefined;
  /** Runs when somebody opens a line, and with null when they close it. Without it the list only shows. */
  onOpenChange?: ((id: string | null) => void) | undefined;
  /** Runs with the name and the value of a field that somebody pressed. `searchFor` makes a search of them. */
  onPick?: ((name: string, value: string) => void) | undefined;
  /** What else to do with the open line, such as a link to its trace. */
  actions?: ReactNode;
  /** Pass your filters here. When they change, a list that holds still shows the new result at once. */
  resetKey?: unknown;
  /** Adds a button to take the search away. Leave it out when there is none. */
  onClearSearch?: (() => void) | undefined;
  /** Shows a placeholder while the lines load. */
  loading?: boolean | undefined;
  /** Says why the lines could not be loaded. Lines you still pass stay in view. */
  error?: string | null | undefined;
  /** Adds a button to load them again. */
  onRetry?: (() => void) | undefined;
  /** Classes for the outer box, for its size or to take its frame away. */
  className?: string | undefined;
};

/** Log lines as they come in, newest first. It does not move while somebody reads. */
export function LogStream({
  lines,
  allLines = lines,
  label = "Log lines",
  search = "",
  openId = null,
  onOpenChange,
  onPick,
  actions,
  resetKey,
  onClearSearch,
  loading = false,
  error,
  onRetry,
  className,
}: LogStreamProps) {
  const root = useRef<HTMLElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const inBrowser = useInBrowser();
  const [was, setReading] = useState(STREAM_AT_REST);
  const note = (change: Partial<StreamReading>) =>
    setReading((now) => ({ ...now, ...change }));
  /** The row that has the focus. */
  const [focusedKey, setFocused] = useState<string | null>(null);
  const [goal, setGoal] = useState(NO_GOAL);
  const go = (next: Partial<ListGoal>) =>
    setGoal(({ id }) => ({ ...NO_GOAL, ...next, id: id + 1 }));

  const latest = useMemo(() => newestFirst(lines), [lines]);
  const reading = readStream(
    was,
    { list: latest, all: allLines, resetKey },
    openId,
  );
  if (reading !== was) setReading(reading);
  const held = reading.held?.list ?? null;
  const { limit } = reading;
  const { rows, fresh, open, left } = useMemo(
    () => streamRows(latest, held, openId, limit),
    [latest, held, openId, limit],
  );
  const words = useMemo(() => wordsIn(search), [search]);
  const near = useMemo(
    () =>
      open < 0
        ? []
        : linesAround(reading.held?.all ?? allLines, rows[open]!.line),
    [open, rows, reading.held, allLines],
  );

  const empty = rows.length === 0;
  useEffect(() => {
    if (!list.current) return;
    return watchList(list.current, (box) =>
      setReading((now) => measured(now, box, open)),
    );
  }, [empty, open]);
  useEffect(() => keepFocus(root.current!), []);
  // Another search starts at its top.
  useLayoutEffect(() => {
    if (list.current) showTop(list.current);
  }, [resetKey]);
  useLayoutEffect(() => {
    if (goal.id > 0 && list.current) reachGoal(list.current, goal);
  }, [goal]);

  const focused =
    focusedKey === null ? -1 : rows.findIndex(({ key }) => key === focusedKey);
  const press = (event: MouseEvent) => {
    const index = lineOf(event.target);
    if (index === null || !onOpenChange) return;
    if (index === open) return onOpenChange(null);
    go({ by: keepPlace(index, reading, open) });
    onOpenChange(rows[index]!.line.id);
  };
  const step = (event: KeyboardEvent) => {
    if (event.metaKey || event.altKey || event.ctrlKey || event.shiftKey)
      return;
    if (event.key === "Escape" && open >= 0) {
      event.preventDefault();
      onOpenChange?.(null);
      const to = rowOnClose(rows, open);
      setFocused(rows[open]!.key);
      note({ keyboard: true });
      return go({ focus: to });
    }
    const index = lineOf(event.target);
    if (index === null) return;
    const to = rowForKey(event.key, index, rows.length, reading.view);
    // At an end the key is somebody else's, like a search above.
    if (to === null || to === index) return;
    event.preventDefault();
    setFocused(rows[to]!.key);
    go({ focus: to });
  };
  const focus = (event: FocusEvent) => {
    const index = lineOf(event.target);
    if (index === null) return;
    setFocused(rows[index]!.key);
    if (event.target.matches(":focus-visible")) note({ keyboard: true });
  };
  const blur = (event: FocusEvent) => {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    setFocused(null);
    note({ keyboard: false });
  };

  const showNew = () => {
    onOpenChange?.(null);
    const all = { list: latest, all: allLines, resetKey };
    note({ held: all });
    // The button goes away, and the focus would go with it.
    setFocused(foldLines(latest)[0]?.key ?? null);
    go({ top: true, focus: 0 });
  };

  const { start, drawn, tabStop } = placeRows(
    reading,
    rows.length,
    open,
    focused,
  );
  const { openHeight } = reading;
  const drawRow = ({ index, apart }: (typeof drawn)[number]) => {
    const row = rows[index]!;
    return (
      <div
        role="listitem"
        key={row.key}
        aria-posinset={index + 1}
        aria-setsize={rows.length}
        className={cx(
          apart ? streamClass.apart : streamClass.item,
          index === open && streamClass.opened,
        )}
        style={apart ? { top: topOf(index, open, openHeight) } : undefined}
      >
        <Row
          line={row.line}
          times={row.times}
          index={index}
          time={inBrowser ? formatClock(row.line.at) : ""}
          words={words}
          open={index === open}
          canOpen={onOpenChange !== undefined}
          fresh={row.line.at > reading.seen}
          isStop={index === tabStop}
        />
        {index === open ? (
          <Opened
            key={row.line.id}
            line={row.line}
            times={row.times}
            time={inBrowser ? momentText(row.line.at) : ""}
            firstTime={inBrowser ? momentText(row.firstAt) : ""}
            near={near}
            onPick={onPick}
            actions={actions}
          />
        ) : null}
      </div>
    );
  };

  return (
    <section
      ref={root}
      tabIndex={-1}
      className={cx(streamClass.root, className)}
      data-brick="log-stream"
      aria-label={label}
      // All of it, because the button for the new lines is over the list.
      onPointerEnter={(event) =>
        event.pointerType === "mouse" && note({ pointer: true })
      }
      onPointerLeave={() => note({ pointer: false })}
    >
      <div className={streamClass.over}>
        {error && !empty ? (
          <p role="alert" className={streamClass.stale}>
            {`Not up to date: ${revealHidden(error)} `}
            {onRetry ? (
              <Button variant="ghost" size="text" onClick={onRetry}>
                Try again
              </Button>
            ) : null}
          </p>
        ) : null}
        {fresh > 0 ? (
          <button
            type="button"
            className={streamClass.fresher}
            onClick={showNew}
          >
            {plural(fresh, "new line")}
          </button>
        ) : null}
      </div>
      {empty ? (
        <div className={streamClass.none}>
          {error ? (
            <Notice
              alert
              title="Could not load the lines"
              text={error}
              action={
                onRetry ? <Button onClick={onRetry}>Try again</Button> : null
              }
            />
          ) : loading ? (
            <Placeholder />
          ) : onClearSearch ? (
            <Notice
              title="No line matches"
              action={<Button onClick={onClearSearch}>Clear the search</Button>}
            />
          ) : (
            <Notice
              title="No lines yet"
              text="What your services log shows up here."
            />
          )}
        </div>
      ) : (
        <div
          ref={list}
          className={streamClass.list}
          onClick={press}
          onKeyDown={step}
          onFocus={focus}
          onBlur={blur}
        >
          <div
            role="list"
            aria-label="Lines"
            className={streamClass.all}
            style={{
              height: rowsHigh(rows.length, open < 0 ? 0 : openHeight),
              paddingTop: topOf(start, open, openHeight),
            }}
          >
            {drawn.map(drawRow)}
          </div>
          {left > 0 ? (
            <div className={streamClass.more}>
              <Button
                variant="ghost"
                size="text"
                onClick={() => note({ limit: rows.length * 2 })}
              >
                {`Show more of the ${plural(left, "line")} left`}
              </Button>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}

function Marked({ text, words }: { text: string; words: readonly string[] }) {
  return markWords(text, words).map((piece, index) =>
    piece.found ? (
      <mark key={index} className={streamClass.mark}>
        {piece.text}
      </mark>
    ) : (
      piece.text
    ),
  );
}

const Row = memo(function Row({
  line,
  times,
  index,
  time,
  words,
  open,
  canOpen,
  fresh,
  isStop,
}: {
  line: LogLine;
  times: number;
  index: number;
  time: string;
  words: readonly string[];
  open: boolean;
  canOpen: boolean;
  fresh: boolean;
  /** Tab goes to one row, and the arrow keys to the others. */
  isStop: boolean;
}) {
  const { message, service } = shownLine(line);
  return (
    <button
      type="button"
      data-line={index}
      tabIndex={isStop ? 0 : -1}
      aria-expanded={canOpen ? open : undefined}
      className={cx(streamClass.row, fresh && streamClass.fresh)}
    >
      <span className={streamClass.time}>
        {time}
        {time ? (
          <span className={streamClass.part}>{millisOf(line.at)}</span>
        ) : null}
      </span>{" "}
      <span className={LEVEL_TEXT[line.level]}>{line.level}</span>{" "}
      <span className={streamClass.service}>{rowText(service)}</span>{" "}
      <span
        className={cx(
          streamClass.message,
          line.level === "debug" && streamClass.calm,
        )}
      >
        <Marked text={rowText(message)} words={words} />
        {open ? null : (
          <span className={streamClass.summary}>
            <Marked text={` ${summaryOf(line).join("  ")}`} words={words} />
          </span>
        )}
      </span>
      {times > 1 ? (
        <span className={streamClass.times}>{formatCount(times)} times</span>
      ) : null}
    </button>
  );
});

function Opened({
  line,
  times,
  time,
  firstTime,
  near,
  onPick,
  actions,
}: {
  line: LogLine;
  times: number;
  time: string;
  firstTime: string;
  near: readonly NearLine[];
  onPick: LogStreamProps["onPick"];
  actions: ReactNode;
}) {
  const { heading, rest } = headingOf(line);
  const { service, fields } = shownLine(line);
  const fact = (name: string, value: ReactNode, key = name) => (
    <div key={key} className={streamClass.fact}>
      <dt className={streamClass.name}>{name}</dt>
      <dd className={streamClass.value}>{value}</dd>
    </div>
  );
  const pick = (name: string, text: string) =>
    onPick ? (
      <button
        type="button"
        className={streamClass.pick}
        title="Show only these"
        onClick={() => onPick(name, text)}
      >
        {fieldText(text) || "Empty"}
      </button>
    ) : (
      fieldText(text) || "Empty"
    );
  return (
    <div data-open="" className={streamClass.open}>
      <div className={streamClass.wide}>
        <h3 className={streamClass.heading}>{heading}</h3>
        {rest === null ? null : <TextBlock title="All of it" text={rest} />}
      </div>
      <dl className={streamClass.facts}>
        {fact("time", time)}
        {times > 1 ? fact("first time", firstTime) : null}
        {service ? fact("service", pick("service", service)) : null}
        {fields.map(({ name, text }, index) =>
          fact(name, pick(name, text), `field ${index}`),
        )}
      </dl>
      <div className={streamClass.near}>
        {near.length > 0 ? (
          <h4 className={streamClass.nearTitle}>Just before and after</h4>
        ) : null}
        <ul>
          {near.map((each) => {
            const { message, service: from } = shownLine(each.line);
            return (
              <li
                key={each.line.id}
                className={streamClass.nearLine}
                aria-current={each.line.id === line.id || undefined}
              >
                <span>{each.offset}</span>
                <span className="truncate">
                  {rowText(from ? `${from}  ${message}` : message)}
                </span>
              </li>
            );
          })}
        </ul>
        <div className={streamClass.actions}>
          {actions}
          <CopyButton
            text={JSON.stringify(line, null, 2)}
            label="Copy as JSON"
            word="Copy as JSON"
          />
        </div>
      </div>
    </div>
  );
}

const WIDTHS = ["w-3/5", "w-4/5", "w-1/2", "w-2/3"];

function Placeholder() {
  return (
    <div role="status" className={cx(streamClass.list, "size-full")}>
      <span className="sr-only">Loading the lines</span>
      {Array.from({ length: 12 }, (_, index) => (
        <div key={index} className={streamClass.waiting}>
          <span
            className={cx(streamClass.loading, WIDTHS[index % WIDTHS.length])}
          />
        </div>
      ))}
    </div>
  );
}
