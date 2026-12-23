/*
 * Mounts one item in one state, for scripts/check-items.ts:
 *   ?item=approval-card&state=pending
 *   ?item=eval-table&worst=1000%20cases
 *   ?item=metric-card&state=rate&framework=effect
 *   ?item=metric-card&state=rate&framework=served  (Effect, from a server)
 *   ?screen&framework=effect
 */
import "../../src/styles/app.css";
import { StrictMode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import type { Example } from "../../examples/define";
import type { EffectExample } from "../../examples/effect/define";
import { WORST } from "../../examples/worst";

declare global {
  interface Window {
    /** Draws the item again with other props, at once, so it can be timed. */
    redraw: (props: unknown) => void;
    initialProps: unknown;
    /** Moves the time of the whole screen, in seconds from where it starts. */
    goTo: (seconds: number) => void;
  }
}

const examples = import.meta.glob<Example<object>>("../../examples/*.tsx", {
  import: "default",
});
const effects = import.meta.glob<EffectExample<object>>(
  ["../../examples/effect/*.ts", "!**/define.ts"],
  { import: "default" },
);
const query = new URLSearchParams(location.search);
const framework = query.get("framework") ?? "react";
const element = document.getElementById("root")!;
document.documentElement.classList.toggle("dark", query.has("dark"));

if (query.has("screen")) {
  const { mountScreen } = await import("./screen");
  await mountScreen(element, framework);
} else {
  const item = query.get("item")!;
  const worst = query.get("worst");
  const { states, View } = await examples[`../../examples/${item}.tsx`]!();
  const props = worst
    ? WORST[item]![worst]
    : states.find((state) => state.id === query.get("state"))!.props;
  window.initialProps = props;
  if (framework === "served") {
    const { serve } = await import("./served");
    const example = await effects[`../../examples/effect/${item}.ts`]!();
    await serve(example, element, props as object);
  } else if (framework === "effect") {
    const { mount } = await effects[`../../examples/effect/${item}.ts`]!();
    const view = mount(element, props as object);
    window.redraw = (next) => view.redraw(next as object);
  } else {
    const root = createRoot(element);
    window.redraw = (next) =>
      flushSync(() =>
        root.render(
          <StrictMode>
            <View {...(next as object)} />
          </StrictMode>,
        ),
      );
    window.redraw(props);
  }
}
