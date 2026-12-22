/*
 * Mounts one item in one state, for scripts/check-browser.ts:
 *   ?framework=react&item=approval-card&state=pending
 *   ?framework=react&item=eval-table&worst=1000%20cases
 */
import "../../src/styles/app.css";
import { STATES, type StatefulItem } from "../../examples/states";
import { WORST } from "../../examples/worst";

export type Mount = (
  root: HTMLElement,
  item: StatefulItem,
  props: unknown,
) => (props: unknown) => void;

declare global {
  interface Window {
    /** Draws the item again with other props. */
    redraw: (props: unknown) => void;
    initialProps: unknown;
  }
}

const query = new URLSearchParams(location.search);
const item = query.get("item") as StatefulItem;
const worst = query.get("worst");
const props = worst
  ? (WORST as Record<string, Record<string, unknown>>)[item]![worst]
  : STATES[item].find((state) => state.id === query.get("state"))!.props;
document.documentElement.classList.toggle("dark", query.has("dark"));

const { mount } = (await import("./mount-react")) as { mount: Mount };
window.initialProps = props;
window.redraw = mount(document.getElementById("root")!, item, props);
