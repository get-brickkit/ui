"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type KeyboardEvent,
} from "react";
import { onShortcut, SHORTCUTS } from "../core/kbd";
import { showTop, walkIntoLines } from "../core/log-stream";
import {
  bucketLines,
  findLines,
  searchFor,
  showLines,
  traceOf,
  traceUrlOf,
  type LogLevel,
} from "../core/logs";
import { logFeed } from "../core/logs-example";
import { BARE, logsScreenClass } from "../core/logs-screen-styles";
import { buttonClass, cx } from "../core/styles";
import { chartRange, type ChosenWindow } from "../core/window";
import { Button } from "./button";
import { Segmented } from "./choice";
import { Kbd } from "./kbd";
import { LogStream } from "./log-stream";
import { LogVolume } from "./log-volume";

export type LogsScreenProps = {
  /** Stops at what is there now. */
  paused?: boolean | undefined;
  /** Where a trace opens, with `{trace}` in the place of its id. Without it an open line has no link. */
  traceUrl?: string | undefined;
  /** Classes for the outer box, for its size or to take its frame away. */
  className?: string | undefined;
};

/** The chart shows the last 60 of these, which is fifteen minutes. */
const BUCKET_MS = 15_000;
const BUCKETS = 60;
const ALL = "*";

const never = () => () => {};

/** Log lines as they come in, with a search, and how many there are over time. */
export function LogsScreen({
  paused = false,
  traceUrl,
  className,
}: LogsScreenProps) {
  const [stopped, setStopped] = useState(false);
  const still = paused || stopped;
  const live = useSyncExternalStore(
    still ? never : logFeed.subscribe,
    logFeed.get,
    () => logFeed.first,
  );
  // Another screen can move the feed on while this one holds still.
  const [held, setHeld] = useState(still ? live : null);
  if (still !== (held !== null)) setHeld(still ? live : null);
  const { now, lines } = held ?? live;

  const [search, setSearch] = useState("");
  const [service, setService] = useState(ALL);
  const [hidden, setHidden] = useState<LogLevel[]>(["debug"]);
  const [window, setWindow] = useState<ChosenWindow | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  const view = useMemo(() => {
    // It moves on with `now`, and holds still while a window is chosen.
    const range = chartRange(now, BUCKET_MS, BUCKETS, window);
    const found = findLines(lines, search, service === ALL ? null : service);
    return {
      buckets: bucketLines(found, range, BUCKET_MS),
      shown: showLines(found, window ?? range, hidden),
    };
  }, [now, lines, search, service, hidden, window]);
  const filters = useMemo(
    () => ({ search, service, hidden, window }),
    [search, service, hidden, window],
  );

  const root = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => walkIntoLines(root.current!), []);
  useEffect(
    () =>
      onShortcut(input.current!, "find", () => {
        input.current!.focus();
        input.current!.select();
      }),
    [],
  );

  const find = (text: string) => {
    setSearch(text);
    setOpenId(null);
  };
  /** From an open line. The search is above it, so the page goes there. */
  const only = (name: string, value: string) => {
    find(searchFor(name, value));
    showTop(root.current!);
  };
  const leave = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    if (openId === null) setSearch("");
    else setOpenId(null);
  };

  const open = openId === null ? null : lines.find(({ id }) => id === openId);
  const trace = open ? traceOf(open) : null;

  return (
    <div ref={root} className={cx(logsScreenClass.root, className)}>
      <div className={logsScreenClass.grid}>
        <div className={logsScreenClass.find}>
          <input
            ref={input}
            type="search"
            className={logsScreenClass.search}
            placeholder="Find a line"
            aria-label="Search the lines"
            aria-keyshortcuts={SHORTCUTS.find.aria}
            autoComplete="off"
            spellCheck={false}
            value={search}
            onChange={(event) => find(event.target.value)}
            onKeyDown={leave}
          />
          <Kbd name="/" silent className={logsScreenClass.key} />
          <button
            type="button"
            className={logsScreenClass.live}
            onClick={() => setStopped(!stopped)}
          >
            <i
              aria-hidden="true"
              className={
                still ? logsScreenClass.pausedMark : logsScreenClass.liveMark
              }
            />
            <span className={logsScreenClass.liveWord}>
              {still ? "Paused" : "Live"}
            </span>
            <span className="sr-only">{still ? ", go on" : ", pause"}</span>
          </button>
        </div>
        <LogVolume
          buckets={view.buckets}
          bucketMs={BUCKET_MS}
          hidden={hidden}
          onHiddenChange={setHidden}
          window={window}
          onWindowChange={setWindow}
          live={!still}
          actions={
            <Segmented
              label="Service"
              value={service}
              onValueChange={setService}
              options={[
                [ALL, "All services"],
                ...logFeed.services.map((name) => [name, name] as const),
              ]}
            />
          }
          className={BARE}
        />
        <LogStream
          lines={view.shown}
          allLines={lines}
          search={search}
          openId={openId}
          onOpenChange={setOpenId}
          onPick={only}
          actions={
            trace ? (
              <>
                <Button
                  variant="ghost"
                  size="text"
                  onClick={() => only(trace.name, trace.text)}
                >
                  Only this request
                </Button>
                {traceUrl ? (
                  <a
                    href={traceUrlOf(traceUrl, trace.text)}
                    className={buttonClass("ghost", "text")}
                  >
                    Open the trace
                  </a>
                ) : null}
              </>
            ) : null
          }
          resetKey={filters}
          loading={live === logFeed.first && lines.length === 0}
          onClearSearch={
            search.trim() || window || service !== ALL
              ? () => {
                  find("");
                  setService(ALL);
                  setWindow(null);
                }
              : lines.length > 0 && hidden.length > 0
                ? () => setHidden([])
                : undefined
          }
          className={BARE}
        />
      </div>
    </div>
  );
}
