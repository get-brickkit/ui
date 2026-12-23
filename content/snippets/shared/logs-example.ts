import type { LogFeed } from "@/components/brick/core/log-feed";
import type { LogLine } from "@/components/brick/core/logs";

let snapshot = { now: Date.now(), lines: [] as LogLine[] };

export const logFeed: LogFeed = {
  first: snapshot,
  // What there is now.
  get: () => snapshot,
  // Tells the screen when there is more.
  subscribe(listener) {
    // It begins by sending what came last, so a pause leaves no gap.
    const source = new EventSource("/api/logs");
    source.onmessage = ({ data }) => {
      const line = JSON.parse(data) as LogLine;
      const lines = [...snapshot.lines, line].slice(-10_000);
      snapshot = { now: Date.now(), lines };
      listener();
    };
    return () => source.close();
  },
  // The services to choose from.
  services: ["orders", "payments", "worker"],
};
