"use client";

import { useState, useSyncExternalStore } from "react";
import { cx } from "../core/styles";
import { sortServices, stateAt } from "../core/uptime";
import { uptimeFeed } from "../core/uptime-example";
import { BARE, ON_ROW, uptimeScreenClass } from "../core/uptime-screen-styles";
import { IncidentTimeline } from "./incident-timeline";
import { ResponseChart } from "./response-chart";
import { ServiceList } from "./service-list";
import { StatusBanner } from "./status-banner";
import { useNow } from "./use-now";

export type UptimeScreenProps = {
  /** Stops at what is there now. */
  paused?: boolean | undefined;
  /** Classes for the outer box, for its size or to take its frame away. */
  className?: string | undefined;
};

const never = () => () => {};
/** The service that needs somebody, to have something to look at. */
const firstOpen = (): string | null =>
  sortServices(uptimeFeed.first.services, uptimeFeed.first.now)[0]?.id ?? null;

/** Whether every service answers, how it was for 90 days, and what went wrong. */
export function UptimeScreen({ paused = false, className }: UptimeScreenProps) {
  const live = useSyncExternalStore(
    paused ? never : uptimeFeed.subscribe,
    uptimeFeed.get,
    () => uptimeFeed.first,
  );
  // Another screen can move the feed on while this one holds still.
  const [held, setHeld] = useState(paused ? live : null);
  if (paused !== (held !== null)) setHeld(paused ? live : null);
  const { now, services, incidents } = held ?? live;
  // Until the first checks are here, it is the time of what is drawn.
  const isStill = paused || live === uptimeFeed.first;
  const at = isStill ? now : undefined;
  const loading = live === uptimeFeed.first && services.length === 0;
  const clock = useNow(true, at);

  const [openId, setOpenId] = useState(firstOpen);
  const open = services.find(({ id }) => id === openId);
  const state = open ? stateAt(open, clock) : "up";
  const lastOutageAt = incidents.reduce<number | null>(
    (last, { endedAt }) =>
      endedAt === null ? last : Math.max(last ?? 0, endedAt),
    null,
  );

  return (
    <div className={cx(uptimeScreenClass.root, className)}>
      <div className={uptimeScreenClass.grid}>
        <StatusBanner
          services={services}
          lastOutageAt={lastOutageAt}
          loading={loading}
          now={at}
          className={`${BARE} ${uptimeScreenClass.status}`}
        />
        <ServiceList
          services={services}
          openId={openId}
          onOpenChange={setOpenId}
          detail={
            open ? (
              <ResponseChart
                label={`Response time of ${open.name}`}
                points={open.points}
                stepMs={uptimeFeed.stepMs}
                state={state}
                since={state === "unknown" ? open.checkedAt : open.since}
                everyMs={open.everyMs}
                className={ON_ROW}
              />
            ) : null
          }
          loading={loading}
          now={at}
          className={BARE}
        />
        <IncidentTimeline
          incidents={incidents}
          loading={loading}
          now={at}
          className={BARE}
        />
      </div>
    </div>
  );
}
