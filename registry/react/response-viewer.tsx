"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ditherMaskStyle, thresholdAt } from "@/lib/dither";
import {
  bodyRows,
  formatBytes,
  readBody,
  responseSize,
  ROWS_AT_ONCE,
  statusTone,
  statusWords,
  TIMING,
  type ApiResponse,
  type BodyRow,
} from "../core/api-response";
import { barClass, markedClass, TOKEN } from "../core/api-styles";
import { formatCount, formatLatency, revealHidden } from "../core/format";
import { PART, responseClass } from "../core/response-viewer-styles";
import { cx, TONE_TEXT } from "../core/styles";
import { runWave } from "../core/wave";
import { Button } from "./button";
import { Notice } from "./notice";
import { CopyButton, TextBlock } from "./text-block";

export type ResponseViewerProps = {
  /** What came back, or null when nothing did yet. */
  response: ApiResponse | null;
  /** A request is on its way. */
  pending?: boolean | undefined;
  /** Says why there is no answer, when the server could not be reached. */
  error?: string | null | undefined;
  /** Adds a button to send the request again when there was no answer. */
  onRetry?: (() => void) | undefined;
  /** The field that is marked here, in the form and in the code, such as `items.sku`. */
  marked?: string | null | undefined;
  /** Runs when somebody points at a field, and with null when they leave it. */
  onMark?: ((field: string | null) => void) | undefined;
  /** More controls, at the right of the title. */
  actions?: ReactNode;
  /** Classes for the outer box, for its size or to take its frame away. */
  className?: string | undefined;
};

const WAITED = ditherMaskStyle(0.5);

/** The answer of a server: its status, how long it took and what it says. */
export function ResponseViewer({
  response,
  pending = false,
  error,
  onRetry,
  marked = null,
  onMark,
  actions,
  className,
}: ResponseViewerProps) {
  const title = useRef<HTMLHeadingElement>(null);
  const retry = () => {
    onRetry?.();
    // The button goes away, and the focus would go with it.
    title.current?.focus({ preventScroll: true });
  };
  const shown = pending || error ? null : response;
  const summary = shown
    ? `${shown.status} ${statusWords(shown.status)}, ${formatLatency(shown.durationMs)}`
    : pending
      ? "Waiting for the server"
      : "";
  return (
    <section
      className={cx(responseClass.root, className)}
      data-brick="response-viewer"
      aria-label="Response"
    >
      <header className={barClass}>
        <h2 ref={title} tabIndex={-1} className={responseClass.title}>
          Response
        </h2>
        {shown?.body ? (
          <CopyButton word text={shown.body} label="Copy the body" />
        ) : null}
        {actions}
      </header>
      <span role="status" className="sr-only">
        {summary}
      </span>
      {shown ? (
        <Answer response={shown} marked={marked} onMark={onMark} />
      ) : (
        <div className={responseClass.empty}>
          {pending ? (
            <>
              <Wave />
              <p className={responseClass.says}>Waiting for the server</p>
            </>
          ) : error ? (
            <Notice
              alert
              title="Could not reach the server"
              text={error}
              action={
                onRetry ? <Button onClick={retry}>Send again</Button> : null
              }
            />
          ) : (
            <p className={responseClass.says}>
              Send the request to see the answer
            </p>
          )}
        </div>
      )}
    </section>
  );
}

const threshold = (column: number, row: number) =>
  thresholdAt("bayer8", column, row);

function Wave() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => runWave(canvas.current!, threshold), []);
  return (
    <canvas ref={canvas} aria-hidden="true" className={responseClass.wave} />
  );
}

function Answer({
  response,
  marked,
  onMark,
}: {
  response: ApiResponse;
  marked: string | null;
  onMark: ((field: string | null) => void) | undefined;
}) {
  const { status, headers = [], timing, durationMs } = response;
  return (
    <>
      <div className={responseClass.summary}>
        <strong
          className={cx(responseClass.status, TONE_TEXT[statusTone(status)])}
        >
          {status}
        </strong>
        <span className="text-muted-foreground">{statusWords(status)}</span>
        <span className={responseClass.facts}>
          <span>{formatLatency(durationMs)}</span>
          <span>{formatBytes(responseSize(response))}</span>
        </span>
      </div>
      {timing ? (
        <div className={responseClass.time}>
          <div className={responseClass.bar} aria-hidden="true">
            {TIMING.map(([part]) => (
              <i
                key={part}
                className={cx(responseClass.part, PART[part])}
                style={{
                  flex: Math.max(0, timing[part]),
                  ...(part === "wait" ? WAITED : {}),
                }}
              />
            ))}
          </div>
          <ul className={responseClass.legend}>
            {TIMING.map(([part, name]) => (
              <li key={part}>
                <i
                  aria-hidden="true"
                  className={cx(responseClass.sign, PART[part])}
                  style={part === "wait" ? WAITED : undefined}
                />
                {`${name} ${formatLatency(timing[part])}`}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {headers.length > 0 ? (
        <details className={responseClass.headers}>
          <summary className={responseClass.headersTitle}>
            {`Headers ${formatCount(headers.length)}`}
          </summary>
          <dl>
            {headers.map(([name, value], index) => (
              <div key={index} className={responseClass.header}>
                <dt className={responseClass.headerName}>
                  {revealHidden(name)}
                </dt>
                <dd className={responseClass.headerValue}>
                  {revealHidden(value)}
                </dd>
              </div>
            ))}
          </dl>
        </details>
      ) : null}
      <Body response={response} marked={marked} onMark={onMark} />
    </>
  );
}

function Body({
  response,
  marked,
  onMark,
}: {
  response: ApiResponse;
  marked: string | null;
  onMark: ((field: string | null) => void) | undefined;
}) {
  const body = useMemo(() => readBody(response), [response]);
  const box = useRef<HTMLDivElement>(null);
  const [folded, setFolded] = useState<string[]>([]);
  const [limit, setLimit] = useState(ROWS_AT_ONCE);
  const [shown, setShown] = useState(response);
  if (shown !== response) {
    // Another answer opens as if it was the first.
    setShown(response);
    setFolded([]);
    setLimit(ROWS_AT_ONCE);
  }
  if (body.kind === "empty") {
    return (
      <div className={cx(responseClass.empty, "border-t border-border")}>
        <p>This answer has no body.</p>
      </div>
    );
  }
  if (body.kind === "text") {
    return (
      <div className={responseClass.body}>
        <TextBlock bare title="Body" text={body.text} />
      </div>
    );
  }
  const { rows, more } = bodyRows(body.value, folded, limit);
  const showMore = () => {
    const next = limit + ROWS_AT_ONCE * 5;
    setLimit(next);
    // With the last rows the button goes away, and the focus with it.
    if (!bodyRows(body.value, folded, next).more) {
      box.current?.focus({ preventScroll: true });
    }
  };
  return (
    <div
      ref={box}
      className={responseClass.body}
      // A box that scrolls has to be reachable with the keyboard.
      tabIndex={0}
      role="group"
      aria-label="Body"
    >
      <div className={responseClass.rows}>
        {rows.map((row) => (
          <Line
            key={row.key}
            row={row}
            marked={row.mark !== null && !row.inList && row.mark === marked}
            onMark={onMark}
            onFold={() =>
              setFolded(
                row.open
                  ? [...folded, row.key]
                  : folded.filter((key) => key !== row.key),
              )
            }
          />
        ))}
      </div>
      {more ? (
        <button type="button" className={responseClass.more} onClick={showMore}>
          Show more
        </button>
      ) : null}
    </div>
  );
}

function Line({
  row,
  marked,
  onMark,
  onFold,
}: {
  row: BodyRow;
  marked: boolean;
  onMark: ((field: string | null) => void) | undefined;
  onFold: () => void;
}) {
  const { depth, name, inList, open, kind } = row;
  const label =
    name === null ? null : (
      <>
        <span
          className={cx(markedClass, inList ? responseClass.holds : TOKEN.name)}
          data-marked={marked || undefined}
          {...(inList
            ? {}
            : {
                onPointerEnter: () => onMark?.(row.mark),
                onPointerLeave: () => onMark?.(null),
              })}
        >
          {revealHidden(name)}
        </span>
        {": "}
      </>
    );
  const value = (
    <span
      className={
        kind === "holds"
          ? responseClass.holds
          : cx(TOKEN[kind], responseClass.long)
      }
    >
      {revealHidden(row.text)}
    </span>
  );
  return (
    <div className={responseClass.row}>
      <span aria-hidden="true" style={responseClass.inside(depth)} />
      {open === null ? (
        <span className={responseClass.leaf}>
          {label}
          {value}
          {row.hidden > 0 ? (
            <span className={responseClass.holds}>
              {` ${formatCount(row.hidden)} more characters`}
            </span>
          ) : null}
        </span>
      ) : (
        <button
          type="button"
          className={responseClass.fold}
          aria-expanded={open}
          onClick={onFold}
        >
          {open ? (
            <ChevronDown aria-hidden="true" />
          ) : (
            <ChevronRight aria-hidden="true" />
          )}
          <span>
            {label}
            {value}
          </span>
        </button>
      )}
    </div>
  );
}
