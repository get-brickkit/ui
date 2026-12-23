import { lazy, useState, type CSSProperties } from "react";
import { Segmented } from "~registry/react/choice";
import { Box } from "./box";

const FormBox = lazy(() => import("./boxes/form"));

const COLOURS = {
  Orange: ["#ff6b3d", "#190700"],
  Blue: ["#2563eb", "#ffffff"],
  Green: ["#22c55e", "#03150a"],
  Violet: ["#7c3aed", "#ffffff"],
} as const;
type Colour = keyof typeof COLOURS;
const CORNERS = [
  ["0rem", "Square"],
  ["0.5rem", "Soft"],
  ["1rem", "Round"],
] as const;

/** One component, and two of the variables that it reads. */
export function Theme() {
  const [colour, setColour] = useState<Colour>("Blue");
  const [radius, setRadius] = useState<string>("0.5rem");
  const [primary, text] = COLOURS[colour];
  const theme = {
    "--primary": primary,
    "--primary-foreground": text,
    "--ring": primary,
    "--radius": radius,
  };
  return (
    <section className="section split" aria-labelledby="theme">
      <div className="words">
        <h2 id="theme">It already looks like your app</h2>
        <p>
          A component brings no theme. It reads the shadcn variables in your
          stylesheet, so change those and it follows.
        </p>
        <div className="theme">
          <div role="radiogroup" aria-label="Colour" className="swatches">
            {(Object.keys(COLOURS) as Colour[]).map((each) => (
              <label key={each} style={{ background: COLOURS[each][0] }}>
                <input
                  type="radio"
                  name="colour"
                  className="sr-only"
                  checked={each === colour}
                  onChange={() => setColour(each)}
                />
                <span className="sr-only">{each}</span>
              </label>
            ))}
          </div>
          <Segmented
            label="Corners"
            value={radius}
            onValueChange={setRadius}
            options={CORNERS}
          />
          <pre aria-label="Your stylesheet">
            <code>{`--primary: ${primary};\n--radius: ${radius};`}</code>
          </pre>
        </div>
      </div>
      <div style={theme as CSSProperties} className="grid min-w-0">
        <Box name="theme">
          <FormBox />
        </Box>
      </div>
    </section>
  );
}
