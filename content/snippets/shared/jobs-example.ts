import type { JobsFeed, JobsSnapshot } from "@/components/brick/core/jobs-feed";

let snapshot: JobsSnapshot = {
  now: Date.now(),
  disconnectedAt: null,
  queues: [],
  jobs: [],
  counts: {
    running: 0,
    stalled: 0,
    retrying: 0,
    waiting: 0,
    failed: 0,
    done: 0,
    stopped: 0,
  },
  failures: [],
  schedules: [],
};

export const jobsFeed: JobsFeed = {
  first: snapshot,
  // One bar of a queue's history for every five seconds.
  stepMs: 5000,
  // What there is now.
  get: () => snapshot,
  // Tells the screen when there is more.
  subscribe(listener) {
    const source = new EventSource("/api/jobs");
    source.onmessage = ({ data }) => {
      snapshot = JSON.parse(data) as JobsSnapshot;
      listener();
    };
    // It connects again by itself, and the next message has all of it.
    source.onerror = () => {
      const disconnectedAt = snapshot.disconnectedAt ?? Date.now();
      snapshot = { ...snapshot, disconnectedAt };
      listener();
    };
    return () => source.close();
  },
  // Takes what somebody asks for to your server.
  async ask(request) {
    const response = await fetch("/api/jobs", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(request),
    });
    if (!response.ok) throw new Error(await response.text());
  },
};
