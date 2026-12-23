import { useId, useState, type CSSProperties } from "react";
import type { Decision } from "~registry/core/run-events";
import { findTool } from "~registry/core/run-state";
import { ApprovalCard } from "~registry/react/approval-card";
import { Segmented } from "~registry/react/choice";
import { CopyButton } from "~registry/react/text-block";
import { extend, runWith } from "./calls";

type Mode = "light" | "dark";
/** `primary` and the text on it, readable in both modes. */
type Accent = Record<Mode, readonly [primary: string, on: string]>;

const ACCENTS = {
  Orange: { light: ["#ff6b3d", "#190700"], dark: ["#ff6b3d", "#190700"] },
  Blue: { light: ["#1d4ed8", "#ffffff"], dark: ["#7aa2ff", "#0a1020"] },
  Green: { light: ["#15703a", "#ffffff"], dark: ["#6ee7a0", "#052012"] },
  Violet: { light: ["#6d28d9", "#ffffff"], dark: ["#b79bff", "#140a2e"] },
  Ink: { light: ["#171717", "#fafafa"], dark: ["#e5e5e5", "#171717"] },
} satisfies Record<string, Accent>;
type Name = keyof typeof ACCENTS;
const NAMES = Object.keys(ACCENTS) as Name[];

const colours = (name: Name, mode: Mode) => {
  const [primary, on] = ACCENTS[name][mode];
  return {
    "--primary": primary,
    "--primary-foreground": on,
    "--ring": primary,
  };
};
const rem = (pixels: number) => `${pixels / 16}rem`;
const rule = (selector: string, variables: Record<string, string>) =>
  `${selector} {\n${Object.entries(variables)
    .map(([name, value]) => `  ${name}: ${value};`)
    .join("\n")}\n}`;

/** An item in the theme of a stock shadcn project, which the visitor changes. */
export function Theme() {
  const id = useId();
  const [accent, setAccent] = useState<Name>("Blue");
  const [radius, setRadius] = useState(10);
  const [mode, setMode] = useState<Mode>("light");
  const rules = [
    rule(":root", { "--radius": rem(radius), ...colours(accent, "light") }),
    rule(".dark", colours(accent, "dark")),
  ];
  return (
    <section className="section theme" aria-labelledby="theme">
      <div className="words">
        <h2 id="theme">It already looks like your app</h2>
        <p>
          A component brings no theme. It reads the shadcn variables in your
          stylesheet, so change those and it follows.
        </p>
        <form onSubmit={(event) => event.preventDefault()}>
          <fieldset>
            <legend>Accent</legend>
            <div className="swatches">
              {NAMES.map((name) => (
                <label key={name}>
                  <input
                    type="radio"
                    name="accent"
                    className="sr-only"
                    checked={name === accent}
                    onChange={() => setAccent(name)}
                  />
                  <i style={{ backgroundColor: ACCENTS[name][mode][0] }} />
                  {name}
                </label>
              ))}
            </div>
          </fieldset>
          <div>
            <label htmlFor={id}>Corner radius</label>
            <div className="slider">
              <input
                id={id}
                type="range"
                min={0}
                max={16}
                value={radius}
                aria-valuetext={rem(radius)}
                onChange={(event) => setRadius(event.target.valueAsNumber)}
              />
              <output htmlFor={id} aria-live="off">
                {rem(radius)}
              </output>
            </div>
          </div>
          <div>
            <p className="mb-3 text-[13px] font-medium" aria-hidden="true">
              Mode
            </p>
            <Segmented
              label="Mode"
              value={mode}
              onValueChange={setMode}
              options={[
                ["light", "Light"],
                ["dark", "Dark"],
              ]}
            />
          </div>
        </form>
      </div>
      <div className="min-w-0">
        <div
          className={`stage-stock stock ${mode === "dark" ? "dark" : ""}`}
          style={
            {
              "--radius": rem(radius),
              ...colours(accent, mode),
            } as CSSProperties
          }
        >
          <Card />
        </div>
        <div className="caption">
          <span>index.css</span>
          <CopyButton text={rules.join("\n\n")} label="Copy the variables" />
        </div>
        <pre tabIndex={0} aria-label="The variables for index.css">
          {rules.map((text) => (
            <code key={text.slice(0, 5)}>{text}</code>
          ))}
        </pre>
      </div>
    </section>
  );
}

const PENDING = runWith([
  {
    type: "tool.started",
    callId: "flag",
    name: "flags.set",
    title: "Turn on the new checkout for everyone",
  },
  {
    type: "tool.input.completed",
    callId: "flag",
    input: { flag: "new-checkout", from: "25%", to: "100%" },
  },
  {
    type: "approval.requested",
    callId: "flag",
    summary: "Moves the flag from a quarter of all visitors to all of them.",
    risk: "medium",
    expiresAt: 600_000,
  },
]);

/** A call that can be decided, and asked for again. */
function Card() {
  const [run, setRun] = useState(PENDING);
  const decide = (decision: Decision, reason: string) =>
    setRun(
      extend(run, [
        {
          type: "approval.resolved",
          callId: "flag",
          decision,
          decidedBy: "you",
          ...(reason ? { reason } : {}),
        },
      ]),
    );
  const decided = run !== PENDING;
  return (
    <>
      <div>
        <ApprovalCard
          key={decided ? "decided" : "pending"}
          call={findTool(run, "flag")!}
          now={8000}
          onDecide={decide}
        />
      </div>
      {decided ? (
        <button type="button" className="act" onClick={() => setRun(PENDING)}>
          Ask again
        </button>
      ) : null}
    </>
  );
}
