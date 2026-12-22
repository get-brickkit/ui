import type { RunEvent } from "@/components/brick/core/run-events";

/** Your own code: the stored events after `afterSeq`, then the new ones. */
type Events = (
  runId: string,
  afterSeq: number,
  signal: AbortSignal,
) => AsyncIterable<RunEvent>;

/** GET /api/runs/:runId/events?after=12 */
export function streamRun(request: Request, runId: string, events: Events) {
  const after =
    request.headers.get("last-event-id") ??
    new URL(request.url).searchParams.get("after") ??
    "0";
  if (!/^\d+$/.test(after)) {
    return new Response("after is not a number", { status: 400 });
  }

  const gone = new AbortController();
  request.signal.addEventListener("abort", () => gone.abort());

  const encoder = new TextEncoder();
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (text: string) => {
        if (!gone.signal.aborted) controller.enqueue(encoder.encode(text));
      };
      // Proxies close a stream that is silent for long, like one that waits
      // for an approval. A line that starts with a colon is a comment.
      const beat = setInterval(() => send(": still here\n\n"), 15_000);
      send(": open\n\n");
      try {
        for await (const event of events(runId, Number(after), gone.signal)) {
          send(`id: ${event.seq}\ndata: ${JSON.stringify(event)}\n\n`);
        }
        if (!gone.signal.aborted) controller.close();
      } catch (error) {
        if (!gone.signal.aborted) controller.error(error);
      } finally {
        clearInterval(beat);
      }
    },
    cancel: () => gone.abort(),
  });

  return new Response(body, {
    headers: {
      "content-type": "text/event-stream",
      "cache-control": "no-cache",
    },
  });
}
