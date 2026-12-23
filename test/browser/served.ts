import { Effect, Scope } from "effect";
import { HtmlHydrate, HtmlServer } from "effect/ui/html";
import type { EffectExample } from "../../examples/effect/define";

/** Puts the HTML of a server in the page, and lets the browser take it over. */
export async function serve(
  { View }: EffectExample<object>,
  element: Element,
  props: object,
) {
  const { html, state } = await Effect.runPromise(
    HtmlServer.renderToHtml(View, Effect.succeed(props)),
  );
  element.innerHTML = html;
  const [first] = element.children;
  await Effect.runPromise(
    Effect.gen(function* () {
      const root = yield* HtmlHydrate.hydrateEffect(
        View,
        Effect.succeed(props),
        element,
        state,
        { head: false },
      );
      yield* root.adopted;
    }).pipe(Scope.provide(Scope.makeUnsafe())),
  );
  if (element.children[0] !== first) console.error("It was drawn again.");
}
