import { useSyncExternalStore } from "react";
import { uptimeFeed } from "~registry/core/uptime-example";
import { StatusBanner } from "~registry/react/status-banner";
import { BARE } from "../bare";

export default function UptimeBox() {
  const { services, incidents } = useSyncExternalStore(
    uptimeFeed.subscribe,
    uptimeFeed.get,
    () => uptimeFeed.first,
  );
  const lastOutageAt = Math.max(
    0,
    ...incidents.map((each) => each.endedAt ?? 0),
  );
  return (
    <StatusBanner
      services={services}
      lastOutageAt={lastOutageAt}
      className={`${BARE} h-full`}
    />
  );
}
