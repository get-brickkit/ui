"use client";

import { formatDate, revealHidden } from "../core/format";
import { incidentClass, STEP_SQUARE } from "../core/incident-timeline-styles";
import { cx } from "../core/styles";
import {
  incidentText,
  sortIncidents,
  stepTime,
  type Incident,
} from "../core/uptime";
import { Button } from "./button";
import { Notice } from "./notice";
import { useInBrowser, useNow } from "./use-now";

export type IncidentTimelineProps = {
  /** The incidents with what happened in each, in any order. */
  incidents: readonly Incident[];
  /** The heading. */
  title?: string | undefined;
  /** Shows a placeholder while the incidents load. */
  loading?: boolean | undefined;
  /** Says why the incidents could not be loaded. */
  error?: string | null | undefined;
  /** Adds a button to load them again. */
  onRetry?: (() => void) | undefined;
  /** The time to measure against, in place of the clock. For tests and still pictures. */
  now?: number | undefined;
  /** Classes for the outer box, for its size or to take its frame away. */
  className?: string | undefined;
};

/** What went wrong and what was done about it, the newest first. */
export function IncidentTimeline({
  incidents,
  title = "Incidents",
  loading = false,
  error,
  onRetry,
  now: fixedNow,
  className,
}: IncidentTimelineProps) {
  const inBrowser = useInBrowser();
  const now = useNow(
    incidents.some((each) => each.endedAt === null),
    fixedNow,
  );
  return (
    <section
      className={cx(incidentClass.root, className)}
      data-brick="incident-timeline"
      aria-label={title}
    >
      <header className={incidentClass.head}>
        <h2 className={incidentClass.heading}>{title}</h2>
      </header>
      {error ? (
        <Notice
          alert
          title="Could not load the incidents"
          text={error}
          action={onRetry ? <Button onClick={onRetry}>Try again</Button> : null}
        />
      ) : loading ? (
        <div role="status" className={incidentClass.list}>
          <span className="sr-only">Loading the incidents</span>
          <div className={incidentClass.loadingTitle} />
          <div className={incidentClass.loadingStep} />
          <div className={incidentClass.loadingStep} />
          <div className={incidentClass.loadingStep} />
        </div>
      ) : (
        <div className={incidentClass.list}>
          {incidents.length === 0 ? (
            <p className={incidentClass.calm}>Nothing went wrong so far.</p>
          ) : null}
          {sortIncidents(incidents).map((incident) => (
            <article key={incident.id} className={incidentClass.incident}>
              <h3 className={incidentClass.title}>
                {revealHidden(incident.title)}
              </h3>
              <p className={incidentClass.when}>
                {inBrowser ? incidentText(incident, now) : null}
              </p>
              <ol className={incidentClass.steps}>
                {incident.steps.map((step) => (
                  <li key={step.id} className={incidentClass.step}>
                    <time
                      className={incidentClass.time}
                      dateTime={new Date(step.at).toISOString()}
                      title={inBrowser ? formatDate(step.at) : undefined}
                    >
                      {inBrowser ? stepTime(step.at, incident.startedAt) : null}
                    </time>
                    <i
                      aria-hidden="true"
                      className={cx(
                        incidentClass.square,
                        STEP_SQUARE[step.tone ?? "plain"],
                      )}
                    />
                    <p className={incidentClass.text}>
                      {revealHidden(step.text)}
                      {step.note ? (
                        <small className={incidentClass.note}>
                          {revealHidden(step.note)}
                        </small>
                      ) : null}
                    </p>
                  </li>
                ))}
              </ol>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
