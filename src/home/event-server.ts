import type { SubscribeToRun } from "~registry/core/run-controller";
import type { RunEvent, RunEventBody } from "~registry/core/run-events";

type Client = Parameters<SubscribeToRun>[0];

/**
 * A server in the page, with its own log of events. It does what the event
 * stream guide asks of yours: it sends what came after a number, then the rest.
 * What it does not do is reach the browser every time.
 */
export class EventServer {
  readonly #log: RunEvent[];
  readonly #clients = new Set<Client>();
  #downUntil = 0;

  constructor(log: readonly RunEvent[] = []) {
    this.#log = [...log];
  }

  readonly subscribe: SubscribeToRun = (client) => {
    if (Date.now() < this.#downUntil) {
      const timer = setTimeout(
        () => client.onError(new Error("The network is down.")),
        50,
      );
      return () => clearTimeout(timer);
    }
    client.onOpen();
    for (const event of this.#log) {
      if (event.seq > client.afterSeq) client.onEvent(event);
    }
    this.#clients.add(client);
    return () => this.#clients.delete(client);
  };

  /** Adds an event, and sends it as often as `copies` says. */
  append(body: RunEventBody, copies = 1): RunEvent {
    const event: RunEvent = {
      seq: this.#log.length + 1,
      at: Date.now(),
      ...body,
    };
    this.#log.push(event);
    for (const client of this.#clients) {
      for (let copy = 0; copy < copies; copy++) client.onEvent(event);
    }
    return event;
  }

  /** Cuts everybody off, and keeps them off for a while. */
  drop(ms: number) {
    this.#downUntil = Date.now() + ms;
    for (const client of this.#clients) {
      client.onError(new Error("The connection was reset."));
    }
  }
}
