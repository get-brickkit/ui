import type {
  UptimeFeed,
  UptimeSnapshot,
} from "@/components/brick/core/uptime-feed";

let snapshot: UptimeSnapshot = {
  now: Date.now(),
  services: [],
  incidents: [],
};

export const uptimeFeed: UptimeFeed = {
  first: snapshot,
  // One point for each quarter of an hour.
  stepMs: 900_000,
  // What there is now.
  get: () => snapshot,
  // Tells the screen when there is more.
  subscribe(listener) {
    const source = new EventSource("/api/uptime");
    source.onmessage = ({ data }) => {
      snapshot = JSON.parse(data) as UptimeSnapshot;
      listener();
    };
    return () => source.close();
  },
};
