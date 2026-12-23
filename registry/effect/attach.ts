import { Effect, Stream } from "effect";
import { Mount } from "effect/ui";

/** Runs `start` on an element, and what it returns when the element goes. */
export const attach = (
  name: string,
  start: (node: HTMLElement) => () => void,
) =>
  Mount.makeStream(name, {}, (node: HTMLElement) =>
    Stream.callback<never>(() =>
      Effect.acquireRelease(
        Effect.sync(() => start(node)),
        (stop) => Effect.sync(stop),
      ),
    ),
  );
