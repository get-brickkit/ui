import { useEffect, useRef, useState } from "react";
import { DitherShader, fillStyle } from "@/lib/dither";

/*
 * A ridge of dots. `fieldHeat` goes from 0 to 1: the ridge gets higher and
 * rougher, and turns from the accent to the colour of failures.
 */
const FIELD = `
float field(vec2 uv, vec2 res, float t) {
  float x = uv.x;
  float y = 1.0 - uv.y * res.y / fieldTall;
  float wave = sin(x * 5.2 + t * 0.5) * 0.05
    + sin(x * 11.0 - t * 0.8) * 0.028
    + sin(x * 23.0 + t * 1.7) * fieldHeat * 0.05;
  float peak = (x - 0.72) * 4.0;
  float ridge = fieldLow + fieldBend * (x - 0.5) * (x - 0.5)
    + (wave - fieldHeat * 0.12 * exp(-peak * peak)) * fieldCalm;
  float below = y - ridge;
  if (below < 0.0) return max(0.0, 0.34 + below * 3.2 / fieldCalm);
  return max(fieldCalm * 0.13, 0.95 - below * (3.4 - fieldHeat * 1.6));
}
`;
const COLOUR = `
vec3 colorField(vec2 uv, vec2 res, float t) {
  return paletteColor(smoothstep(0.24, 0.36, fieldHeat)).rgb;
}
`;

const SHAPE = {
  /** Low, for the foot of a panel. Its size is that of the whole panel. */
  hero: { fieldTall: 180, fieldLow: 0.82, fieldBend: -0.12, fieldCalm: 0.35 },
  closing: { fieldTall: 187, fieldLow: 0.6, fieldBend: 0.5, fieldCalm: 1 },
};
/** What shows before the script runs, and without WebGL. */
const still = {
  hero: fillStyle("gradient", {
    color: "--signal",
    edge: "top",
    from: 0.95,
    to: 0.3,
    length: 34,
    matrix: "bayer8",
  }),
  closing: fillStyle("gradient", {
    color: "--signal",
    edge: "top",
    from: 0.95,
    to: 0.2,
    length: 40,
    matrix: "bayer8",
  }),
};

export function Field({
  shape,
  errorRate,
  moving,
}: {
  shape: keyof typeof SHAPE;
  /** The share of failed requests, from 0 to 1. */
  errorRate: number;
  moving: boolean;
}) {
  const heat = useEased(Math.min(1, errorRate * 1.6), moving);
  return (
    <div className="field" data-shape={shape} data-heat={heat.toFixed(2)}>
      <DitherShader
        field={FIELD}
        colorField={COLOUR}
        uniforms={{ ...SHAPE[shape], fieldHeat: heat }}
        palette={["--background", "--signal", "--destructive"]}
        matrix="bayer8"
        animate={moving}
        fps={15}
        fallback={<div className="field-still" style={still[shape]} />}
        className="size-full"
      />
    </div>
  );
}

/** Follows a value in about a second, or at once when nothing may move. */
function useEased(target: number, moving: boolean): number {
  const [value, setValue] = useState(target);
  const latest = useRef(target);
  useEffect(() => {
    let frame = 0;
    const show = (next: number) => {
      latest.current = next;
      setValue(next);
    };
    const step = () => {
      const left = target - latest.current;
      if (Math.abs(left) < 0.004) return show(target);
      show(latest.current + left * 0.05);
      frame = requestAnimationFrame(step);
    };
    if (moving) step();
    else show(target);
    return () => cancelAnimationFrame(frame);
  }, [target, moving]);
  return value;
}
