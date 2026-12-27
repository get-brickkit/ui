import type { JobsFeed, JobsSnapshot } from "@/components/brick/core/jobs-feed";

const counts = {
  running: 0,
  stalled: 0,
  retrying: 0,
  waiting: 0,
  failed: 0,
  done: 0,
  stopped: 0,
};
const first: JobsSnapshot = {
  now: 0,
  disconnectedAt: null,
  queues: [],
  jobs: [],
  counts,
  queueCounts: {},
  failures: [],
  schedules: [],
};

let snapshot = first;
const listeners = new Set<() => void>();
function show(next: JobsSnapshot) {
  // An answer and the stream can overtake each other.
  if (next.now < snapshot.now) return;
  snapshot = next;
  for (const each of listeners) each();
}

let source: EventSource | undefined;
let again: ReturnType<typeof setTimeout> | undefined;
function connect() {
  source = new EventSource("/api/jobs");
  source.onmessage = ({ data }) => show(JSON.parse(data) as JobsSnapshot);
  source.onerror = () => {
    // Before the first message there is nothing to be out of date.
    if (snapshot !== first && snapshot.disconnectedAt === null) {
      show({ ...snapshot, disconnectedAt: Date.now() });
    }
    // It connects again by itself, but not after an answer such as 502.
    if (source?.readyState === EventSource.CLOSED) {
      again = setTimeout(connect, 3000);
    }
  };
}

export const jobsFeed: JobsFeed = {
  first,
  // One bar of a queue's history for every five seconds.
  stepMs: 5000,
  // What there is now.
  get: () => snapshot,
  // Tells the screen when there is more.
  subscribe(listener) {
    listeners.add(listener);
    if (listeners.size === 1) connect();
    return () => {
      listeners.delete(listener);
      if (listeners.size > 0) return;
      clearTimeout(again);
      source?.close();
      // Nobody keeps it up to date from here on.
      if (snapshot !== first) {
        const disconnectedAt = snapshot.disconnectedAt ?? Date.now();
        snapshot = { ...snapshot, disconnectedAt };
      }
    };
  },
  // Takes what somebody asks for to your server, which answers with the new snapshot.
  async ask(request) {
    const response = await fetch("/api/jobs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
    });
    if (!response.ok) throw new Error(await response.text());
    const next = (await response.json()) as JobsSnapshot;
    // Only the stream knows if the connection is there.
    show({ ...next, disconnectedAt: snapshot.disconnectedAt });
  },
};
