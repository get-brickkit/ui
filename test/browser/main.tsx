/*
 * Mounts one item in one state, for scripts/check-items.ts:
 *   ?item=approval-card&state=pending
 *   ?item=eval-table&worst=1000%20cases
 *   ?item=metric-card&state=rate&framework=effect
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
const item = query.get("item")!;
const worst = query.get("worst");
const { states, View } = await examples[`../../examples/${item}.tsx`]!();
const props = worst
  ? WORST[item]![worst]
  : states.find((state) => state.id === query.get("state"))!.props;
document.documentElement.classList.toggle("dark", query.has("dark"));

const element = document.getElementById("root")!;
window.initialProps = props;
if (query.get("framework") === "effect") {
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
