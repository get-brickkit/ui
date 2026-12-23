"use client";

import { useState, type ReactNode } from "react";
import {
  detailsClass,
  LEVEL_TEXT,
  LINES_AT_ONCE,
} from "../core/details-styles";
import {
  formatDate,
  formatElapsed,
  formatLatency,
  keysOf,
  plural,
  revealHidden,
} from "../core/format";
import {
  OUTCOME_LABEL,
  OUTCOME_TONE,
  outcomeOf,
  requestReport,
  statusText,
  type ApiRequest,
  type RequestLogLine,
} from "../core/requests";
import { cx, panelHead, TONE_TEXT } from "../core/styles";
import { Button } from "./button";
import { Notice } from "./notice";
import { CopyButton, TextBlock } from "./text-block";
import { useInBrowser, useNow } from "./use-now";

export type RequestDetailsProps = {
  /** The request, or null while none is chosen. */
  request: ApiRequest | null;
  /** What it logged, oldest first. */
  logs?: readonly RequestLogLine[] | undefined;
  /** The logs are still on their way. What `request` says shows already. */
  loading?: boolean | undefined;
  /** The logs of this request have been deleted. */
  gone?: boolean | undefined;
  /** Says why the logs could not be loaded. */
  error?: string | null | undefined;
  /** Adds a button to load them again. */
  onRetry?: (() => void) | undefined;
  /** The time to measure a running request against, in place of the clock. For tests and still pictures. */
  now?: number | undefined;
  /** Classes for the outer box, for its size or to take its frame away. */
  className?: string | undefined;
};

/** One request: the facts, what went wrong and what it logged. */
export function RequestDetails(props: RequestDetailsProps) {
  // Another request starts with nothing open.
  return <Details key={props.request?.id} {...props} />;
}

function Details({
  request,
  logs = [],
  loading = false,
  gone = false,
  error,
  onRetry,
  now: fixedNow,
  className,
}: RequestDetailsProps) {
  const inBrowser = useInBrowser();
  const running = request !== null && request.durationMs === null;
  const now = useNow(running, fixedNow);
  const [limit, setLimit] = useState(LINES_AT_ONCE);

  const retry = onRetry ? <Button onClick={onRetry}>Try again</Button> : null;
  const root = {
    className: cx(detailsClass.root, className),
    "data-brick": "request-details",
    "aria-label": "Request details",
  };
  if (!request) {
    return (
      <section {...root}>
        <header className={panelHead.root}>
          <h2 className={panelHead.title}>Request details</h2>
        </header>
        {error ? (
          <Notice
            alert
            title="Could not load the request"
            text={error}
            action={retry}
          />
        ) : loading ? (
          <Placeholder label="Loading the request" rows={6} />
        ) : gone ? (
          <Notice
            title="This request is no longer kept"
            text="It was deleted to make room for newer ones."
          />
        ) : (
          <Notice
            title="No request chosen"
            text="Choose one to see its facts, its error and its logs."
          />
        )}
      </section>
    );
  }

  const outcome = outcomeOf(request);
  const failed = outcome === "client" || outcome === "server";
  const lines = logs.slice(0, limit);
  const keys = keysOf(lines.map((line) => line.id));
  return (
    <section {...root}>
      <header className={panelHead.root}>
        <h2 className={panelHead.title}>Request details</h2>
        <span
          className={cx(detailsClass.status, TONE_TEXT[OUTCOME_TONE[outcome]])}
        >
          {statusText(request)}
        </span>
        <span className="-mx-1.5">
          <CopyButton
            text={requestReport(request, logs)}
            label="Copy the request"
          />
        </span>
      </header>
      <dl className={detailsClass.facts}>
        <Fact name="Request">
          {revealHidden(`${request.method} ${request.route}`)}
        </Fact>
        <Fact name="Started">
          {inBrowser ? formatDate(request.startedAt) : ""}
        </Fact>
        {request.handler ? (
          <Fact name="Handled by">{revealHidden(request.handler)}</Fact>
        ) : null}
        <Fact name="Took">
          {request.durationMs !== null
            ? formatLatency(request.durationMs)
            : now === null
              ? "Still running"
              : `${formatElapsed(now - request.startedAt)} so far`}
        </Fact>
        {request.traceId ? (
          <Fact name="Trace">
            {revealHidden(request.traceId)}
            <span className={detailsClass.copy}>
              <CopyButton text={request.traceId} label="Copy the trace id" />
            </span>
          </Fact>
        ) : null}
      </dl>
      {failed ? (
        <div className={detailsClass.error}>
          <p className={detailsClass.errorTitle}>
            {OUTCOME_LABEL[outcome]}
            {request.error?.name ? `: ${revealHidden(request.error.name)}` : ""}
          </p>
          <p className={detailsClass.errorText}>
            {request.error
              ? revealHidden(request.error.message)
              : request.status === null
                ? "The connection closed before there was an answer."
                : "No message was recorded."}
          </p>
        </div>
      ) : null}
      {request.error?.stack ? (
        <details className={detailsClass.stack}>
          <summary className={detailsClass.stackTitle}>Stack trace</summary>
          <TextBlock title="Stack" tone="error" text={request.error.stack} />
        </details>
      ) : null}
      <h3 className={detailsClass.logs}>
        {logs.length > LINES_AT_ONCE ? plural(logs.length, "log line") : "Logs"}
      </h3>
      {logs.length > 0 ? (
        <div role="list" aria-label="Logs">
          {lines.map((line, index) => (
            <div
              role="listitem"
              key={keys[index]}
              className={detailsClass.line}
            >
              <span className={detailsClass.time}>
                +{formatLatency(line.at - request.startedAt)}
              </span>
              <span className={LEVEL_TEXT[line.level]}>{line.level}</span>
              <span className={detailsClass.message}>
                {revealHidden(line.message)}
              </span>
            </div>
          ))}
        </div>
      ) : null}
      {logs.length > limit ? (
        <Button
          className="mt-2"
          onClick={() => setLimit(limit + LINES_AT_ONCE * 5)}
        >
          {`Show more of the ${plural(logs.length - limit, "line")} left`}
        </Button>
      ) : null}
      {error ? (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <p role="alert" className={detailsClass.failed}>
            Could not load the logs: {revealHidden(error)}
          </p>
          {retry}
        </div>
      ) : loading ? (
        <Placeholder label="Loading the logs" rows={3} />
      ) : gone ? (
        <p className={detailsClass.hint}>The logs are no longer kept.</p>
      ) : logs.length === 0 ? (
        <p className={detailsClass.hint}>
          {running ? "Nothing logged so far." : "It logged nothing."}
        </p>
      ) : null}
    </section>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className={detailsClass.fact}>
      <dt className={detailsClass.name}>{name}</dt>
      <dd className={detailsClass.value}>{children}</dd>
    </div>
  );
}

const WIDTHS = ["w-2/3", "w-5/6", "w-1/2", "w-3/4"];

function Placeholder({ label, rows }: { label: string; rows: number }) {
  return (
    <div role="status">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex h-8 items-center">
          <span
            className={cx(detailsClass.loading, WIDTHS[index % WIDTHS.length])}
          />
        </div>
      ))}
    </div>
  );
}
