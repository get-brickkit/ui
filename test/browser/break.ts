/*
 * The components of the Jobs kit with kind data and with the worst that real
 * queues hold. Only for the dev server, and not part of any build:
 *
 *   bunx vite -c test/browser/vite.config.ts --port 5291
 *   /break.html?data=Worst%20case&framework=effect&dark&rtl&zoom
 */
import "../../src/styles/app.css";
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { BREAK, BREAK_NOW, type BreakData } from "../../examples/break-jobs";
import type { Example } from "../../examples/define";
import type { EffectExample } from "../../examples/effect/define";

const query = new URLSearchParams(location.search);
const chosen = query.get("data") ?? "Worst case";
const framework = query.get("framework") ?? "react";
const has = (name: string) => query.has(name);
document.documentElement.classList.toggle("dark", has("dark"));
if (has("rtl")) document.documentElement.dir = "rtl";
if (has("zoom")) document.documentElement.style.fontSize = "32px";

const examples = import.meta.glob<Example<object>>("../../examples/*.tsx", {
  import: "default",
});
const effects = import.meta.glob<EffectExample<object>>(
  ["../../examples/effect/*.ts", "!**/define.ts"],
  { import: "default" },
);
const root = document.getElementById("root")!;
const box = (parent: HTMLElement, style: string) => {
  const element = document.createElement("div");
  element.style.cssText = style;
  return parent.appendChild(element);
};
async function show(name: string, props: object, parent: HTMLElement) {
  const element = box(parent, "min-width:0;margin-bottom:8px");
  const all = { ...props, now: BREAK_NOW };
  if (framework === "effect") {
    const { mount } = await effects[`../../examples/effect/${name}.ts`]!();
    mount(element, all);
    return;
  }
  const { View } = await examples[`../../examples/${name}.tsx`]!();
  createRoot(element).render(createElement(View, all));
}

const { queues, jobs, details, groups, schedules }: BreakData = BREAK[chosen]!;
await show("queue-overview", { queues }, root);
const wide = innerWidth >= 1100 && !has("zoom");
const grid = box(
  root,
  wide
    ? "display:grid;grid-template-columns:minmax(0,1fr) 420px;gap:8px;align-items:start"
    : "",
);
const main = box(grid, "min-width:0");
const side = box(grid, "min-width:0");
await show("job-list", { jobs }, main);
for (const job of details) await show("job-details", { job }, main);
await show("failed-jobs", { groups }, side);
await show("job-schedule", { schedules }, side);

const toggle = document.getElementById("toggle")!;
toggle.style.cssText =
  "position:fixed;bottom:12px;left:50%;transform:translateX(-50%);display:flex;padding:3px;border-radius:99px;background:#d4d4d4;font:12px system-ui;z-index:99;white-space:nowrap";
const link = (
  text: string,
  change: (to: URLSearchParams) => void,
  on: boolean,
) => {
  const to = new URLSearchParams(query);
  change(to);
  const element = document.createElement("a");
  element.textContent = text;
  element.href = `?${to}`;
  element.style.cssText = `padding:4px 9px;border-radius:99px;color:#111;${on ? "background:#fff" : ""}`;
  toggle.append(element);
};
for (const name of Object.keys(BREAK)) {
  link(name, (to) => to.set("data", name), name === chosen);
}
link(
  "Effect",
  (to) => to.set("framework", framework === "effect" ? "react" : "effect"),
  framework === "effect",
);
for (const name of ["dark", "rtl", "zoom"]) {
  link(
    name,
    (to) => (has(name) ? to.delete(name) : to.set(name, "")),
    has(name),
  );
}
document.body.dataset.ready = "";
