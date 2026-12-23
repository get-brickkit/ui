import { Effect, Queue, Schema, Stream } from "effect";
import { Subscription, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { sortServices, stateAt } from "../core/uptime";
import { uptimeFeed } from "../core/uptime-example";
import type { UptimeSnapshot } from "../core/uptime-feed";
import { BARE, ON_ROW, uptimeScreenClass } from "../core/uptime-screen-styles";
import { IncidentTimeline } from "./incident-timeline";
import { nowWhile } from "./now";
import { ResponseChart } from "./response-chart";
import { ServiceList } from "./service-list";
import { StatusBanner } from "./status-banner";
import { Incident, ResponsePoint, Service } from "./uptime-schema";

export const UptimeScreenProps = Schema.Struct({
  /** Stops at what is there now. */
  paused: Schema.optional(Schema.Boolean),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});

const Snapshot = {
  now: Schema.Number,
  services: Schema.Array(Service),
  /** The response times of each service, in the same order. */
  points: Schema.Array(Schema.Array(ResponsePoint)),
  incidents: Schema.Array(Incident),
};

const UptimeScreenMessage = UiSchema.TaggedEnum({
  ReceivedChecks: Snapshot,
  TickedClock: { clock: Schema.Number },
  OpenedService: { id: Schema.NullOr(Schema.String) },
});

const fieldsOf = ({ now, services, incidents }: UptimeSnapshot) => ({
  now,
  services,
  points: services.map(({ points }) => points),
  incidents,
});

const followFeed = Subscription.make("feed", [], () =>
  Stream.callback<typeof UptimeScreenMessage.Type>((queue) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        const send = () =>
          Queue.offerUnsafe(
            queue,
            UptimeScreenMessage.ReceivedChecks(fieldsOf(uptimeFeed.get())),
          );
        const stop = uptimeFeed.subscribe(send);
        // Another screen may have moved it on.
        send();
        return stop;
      }),
      (stop) => Effect.sync(stop),
    ),
  ),
);

/** Whether every service answers, how it was for 90 days, and what went wrong. */
export const UptimeScreen = Html.component({
  name: "UptimeScreen",
  props: UptimeScreenProps,
  model: Schema.Struct({
    ...Snapshot,
    /** Until the first checks are here, it is the time of what is drawn. */
    isFirst: Schema.Boolean,
    clock: Schema.NullOr(Schema.Number),
    openId: Schema.NullOr(Schema.String),
  }),
  message: UptimeScreenMessage,
}).make({
  init: ($) => {
    const { first } = uptimeFeed;
    // Paused, nothing brings the newer ones, and another screen may have them.
    const shown = $.props.paused ? uptimeFeed.get() : first;
    return {
      ...fieldsOf(shown),
      isFirst: shown === first,
      clock: null,
      // The service that needs somebody, to have something to look at.
      openId: sortServices(first.services, first.now)[0]?.id ?? null,
    };
  },
  update: {
    ReceivedChecks: ($, { now, services, points, incidents }) =>
      $.set({ ...$.model, now, services, points, incidents, isFirst: false }),
    TickedClock: ($, { clock }) => $.evolve({ clock }),
    OpenedService: ($, { id }) => $.evolve({ openId: id }),
  },
  subscriptions: ({ props }) => [
    !props.paused && followFeed,
    !props.paused &&
      nowWhile(true, (clock) => UptimeScreenMessage.TickedClock({ clock })),
  ],
  view: (h, model) => {
    const { paused = false, className } = h.props;
    const { now, services, incidents, openId } = model;
    const loading = model.isFirst && services.length === 0;
    const at = paused || model.isFirst ? now : undefined;
    const index = services.findIndex(({ id }) => id === openId);
    const open = services[index];
    const state = open ? stateAt(open, at ?? model.clock) : "up";
    const lastOutageAt = incidents.reduce<number | null>(
      (last, { endedAt }) =>
        endedAt === null ? last : Math.max(last ?? 0, endedAt),
      null,
    );
    return h.div.class(uptimeScreenClass.root, className).children(
      h.div.class(uptimeScreenClass.grid).children(
        StatusBanner(h, {
          props: {
            services,
            lastOutageAt,
            loading,
            now: at,
            className: `${BARE} ${uptimeScreenClass.status}`,
          },
          onEmit: { RequestedRetry: () => undefined },
        }),
        ServiceList(h, {
          props: {
            services,
            openId,
            canOpen: true,
            loading,
            now: at,
            className: BARE,
          },
          slots: {
            // A list, because TypeScript 6 gives up on the type of one element.
            detail: open
              ? [
                  ResponseChart(h, {
                    key: open.id,
                    props: {
                      label: `Response time of ${open.name}`,
                      points: model.points[index]!,
                      stepMs: uptimeFeed.stepMs,
                      state,
                      since: state === "unknown" ? open.checkedAt : open.since,
                      everyMs: open.everyMs,
                      className: ON_ROW,
                    },
                    onEmit: { RequestedRetry: () => undefined },
                  }),
                ]
              : [],
          },
          onEmit: {
            RequestedOpen: ({ id }) =>
              UptimeScreenMessage.OpenedService({ id }),
            RequestedRetry: () => undefined,
          },
        }),
        IncidentTimeline(h, {
          props: { incidents, loading, now: at, className: BARE },
          onEmit: { RequestedRetry: () => undefined },
        }),
      ),
    );
  },
});
