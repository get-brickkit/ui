import { Effect, Queue, Stream } from "effect";
import { Subscription } from "effect/ui";
import { clock } from "../core/clock";

/**
 * Sends the time as soon as the component is in a browser, and then again and
 * again while `live`. Until the first one, `now` in the Model is null, on the
 * server and in the browser alike, so both draw the same text.
 */
export const nowWhile = <M>(live: boolean, message: (now: number) => M) =>
  Subscription.make("now", [live], ([moving]) =>
    Stream.callback<M>((queue) => {
      const send = () => Queue.offerUnsafe(queue, message(clock.getSnapshot()));
      return Effect.acquireRelease(
        Effect.sync(() => {
          send();
          return moving ? clock.subscribe(send) : () => {};
        }),
        (stop) => Effect.sync(stop),
      );
    }),
  );
