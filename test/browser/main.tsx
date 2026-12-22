/*
 * Mounts one item in one state, for scripts/check-items.ts:
 *   ?item=approval-card&state=pending
 *   ?item=eval-table&worst=1000%20cases
 */
import "../../src/styles/app.css";
import { StrictMode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import type { Example } from "../../examples/define";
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
const query = new URLSearchParams(location.search);
const item = query.get("item")!;
const worst = query.get("worst");
const { states, View } = await examples[`../../examples/${item}.tsx`]!();
const props = worst
  ? WORST[item]![worst]
  : states.find((state) => state.id === query.get("state"))!.props;
document.documentElement.classList.toggle("dark", query.has("dark"));

const root = createRoot(document.getElementById("root")!);
window.initialProps = props;
window.redraw = (next) =>
  flushSync(() =>
    root.render(
      <StrictMode>
        <View {...(next as object)} />
      </StrictMode>,
    ),
  );
window.redraw(props);
