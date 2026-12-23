import type { RequestFeed } from "@/components/brick/core/request-feed";
import type { ApiRequest } from "@/components/brick/core/requests";

let snapshot = { now: Date.now(), requests: [] as ApiRequest[] };

export const requestFeed: RequestFeed = {
  first: snapshot,
  // What there is now.
  get: () => snapshot,
  // Tells the screen when there is more.
  subscribe(listener) {
    // It begins by sending what came last, so a pause leaves no gap.
    const source = new EventSource("/api/requests");
    source.onmessage = ({ data }) => {
      const request = JSON.parse(data) as ApiRequest;
      const requests = snapshot.requests.filter(({ id }) => id !== request.id);
      snapshot = {
        now: Date.now(),
        requests: [...requests, request].slice(-10_000),
      };
      listener();
    };
    return () => source.close();
  },
  // The trace and the logs of the request that somebody chose.
  open: async ({ id }) => (await fetch(`/api/requests/${id}`)).json(),
};
