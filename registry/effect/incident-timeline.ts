import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { formatDate, revealHidden } from "../core/format";
import { incidentClass, STEP_SQUARE } from "../core/incident-timeline-styles";
import { incidentText, sortIncidents, stepTime } from "../core/uptime";
import { Button } from "./button";
import { Notice } from "./notice";
import { nowWhile } from "./now";
import { Incident } from "./uptime-schema";

export const IncidentTimelineProps = Schema.Struct({
  /** The incidents with what happened in each, in any order. */
  incidents: Schema.Array(Incident),
  /** The heading. */
  title: Schema.optional(Schema.String),
  /** Shows a placeholder while the incidents load. */
  loading: Schema.optional(Schema.Boolean),
  /** Says why the incidents could not be loaded. */
  error: Schema.optional(Schema.NullOr(Schema.String)),
  /** Adds a button to load them again, which sends `RequestedRetry`. */
  canRetry: Schema.optional(Schema.Boolean),
  /** The time to measure against, in place of the clock. For tests and still pictures. */
  now: Schema.optional(Schema.Number),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});

export const IncidentTimelineEvents = UiSchema.TaggedEnum({
  /** Somebody wants to load the incidents again. */
  RequestedRetry: {},
});

const IncidentTimelineMessage = UiSchema.TaggedEnum({
  TickedClock: { now: Schema.Number },
  ClickedRetry: {},
});

/** What went wrong and what was done about it, the newest first. */
export const IncidentTimeline = Html.component({
  name: "IncidentTimeline",
  props: IncidentTimelineProps,
  model: Schema.Struct({ now: Schema.NullOr(Schema.Number) }),
  message: IncidentTimelineMessage,
  events: IncidentTimelineEvents,
}).make({
  init: () => ({ now: null }),
  update: {
    TickedClock: ($, { now }) => $.evolve({ now }),
    ClickedRetry: ($) => $.emit(IncidentTimelineEvents.RequestedRetry()),
  },
  subscriptions: ({ props }) => [
    nowWhile(
      props.now === undefined &&
        props.incidents.some((each) => each.endedAt === null),
      (now) => IncidentTimelineMessage.TickedClock({ now }),
    ),
  ],
  view: (h, model) => {
    const {
      incidents,
      title = "Incidents",
      loading = false,
      error,
      canRetry = false,
      className,
    } = h.props;
    const inBrowser = model.now !== null;
    const now = h.props.now ?? model.now;
    return h.section
      .class(incidentClass.root, className)
      .attrs({ "data-brick": "incident-timeline", "aria-label": title })
      .children(
        h.header
          .key("head")
          .class(incidentClass.head)
          .children(h.h2.class(incidentClass.heading).children(title)),
        error
          ? Notice(h, {
              alert: true,
              title: "Could not load the incidents",
              text: error,
              action: canRetry
                ? [
                    Button(h)
                      .on("click", IncidentTimelineMessage.ClickedRetry())
                      .children("Try again"),
                  ]
                : [],
            })
          : loading
            ? h.div
                .key("loading")
                .class(incidentClass.list)
                .attr("role", "status")
                .children(
                  h.span.class("sr-only").children("Loading the incidents"),
                  h.div.key("title").class(incidentClass.loadingTitle),
                  ["one", "two", "three"].map((each) =>
                    h.div.key(each).class(incidentClass.loadingStep),
                  ),
                )
            : h.div
                .key("incidents")
                .class(incidentClass.list)
                .children(
                  incidents.length === 0
                    ? h.p
                        .key("calm")
                        .class(incidentClass.calm)
                        .children("Nothing went wrong so far.")
                    : null,
                  sortIncidents(incidents).map((incident) =>
                    h.article
                      .key(`incident ${incident.id}`)
                      .class(incidentClass.incident)
                      .children(
                        h.h3
                          .key("title")
                          .class(incidentClass.title)
                          .children(revealHidden(incident.title)),
                        h.p
                          .key("when")
                          .class(incidentClass.when)
                          .children(
                            inBrowser ? incidentText(incident, now) : null,
                          ),
                        h.ol
                          .key("steps")
                          .class(incidentClass.steps)
                          .children(
                            incident.steps.map((step) =>
                              h.li
                                .key(step.id)
                                .class(incidentClass.step)
                                .children(
                                  h.time
                                    .key("time")
                                    .class(incidentClass.time)
                                    .attrs({
                                      datetime: new Date(step.at).toISOString(),
                                      title: inBrowser
                                        ? formatDate(step.at)
                                        : undefined,
                                    })
                                    .children(
                                      inBrowser
                                        ? stepTime(step.at, incident.startedAt)
                                        : null,
                                    ),
                                  h.i
                                    .key("square")
                                    .class(
                                      incidentClass.square,
                                      STEP_SQUARE[step.tone ?? "plain"],
                                    )
                                    .attr("aria-hidden", "true"),
                                  h.p
                                    .key("text")
                                    .class(incidentClass.text)
                                    .children(
                                      revealHidden(step.text),
                                      step.note
                                        ? h.small
                                            .class(incidentClass.note)
                                            .children(revealHidden(step.note))
                                        : null,
                                    ),
                                ),
                            ),
                          ),
                      ),
                  ),
                ),
      );
  },
});
