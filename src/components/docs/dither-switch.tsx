import { Link } from "@tanstack/react-router";
import { dither } from "@/lib/choice";

const NAMES = { on: "Dithered", off: "Smooth" };

/** Textures, or gradients and flat colours, for every chart on the site. */
export function DitherSwitch() {
  const chosen = dither.use();
  return (
    <div role="group" aria-label="Charts" className="dither-switch">
      {dither.options.map((each) => (
        <button
          key={each}
          type="button"
          className="tab"
          aria-pressed={each === chosen}
          onClick={() => dither.set(each)}
        >
          {NAMES[each]}
        </button>
      ))}
    </div>
  );
}

/** How to have it in your own project, for who has just chosen it here. */
export function SmoothHint() {
  if (dither.use() === "on") return null;
  return (
    <p className="smooth-hint">
      For smooth charts in your app, put <code>data-dither="off"</code> on the
      page or around one chart.{" "}
      <Link to="/docs/$" params={{ _splat: "theming" }} hash="textures">
        More in Theming
      </Link>
    </p>
  );
}
