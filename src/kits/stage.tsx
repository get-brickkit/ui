import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { DitherSwitch } from "@/components/docs/dither-switch";
import { ItemView } from "@/components/docs/item-view";
import type { DocPage, Framework } from "@/lib/docs-types";
import type { Screen } from "./screens";

const LIVE = {};

/** The screen of a kit, and above it the names of what is on it. */
export function Stage({
  kit,
  view,
  parts,
  dithered,
  versions,
}: {
  kit: string;
  view: Screen;
  parts: NonNullable<DocPage["parts"]>;
  dithered: boolean;
  versions: Array<{ slot: string; framework: Framework }>;
}) {
  const [shown, setShown] = useState<string | null>(null);
  const screen = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!shown) return;
    const found = screen.current!.querySelectorAll(`[data-brick="${shown}"]`);
    for (const each of found) each.setAttribute("data-shown", "");
    return () => {
      for (const each of found) each.removeAttribute("data-shown");
    };
  }, [shown]);
  return (
    <section className="kit-stage" aria-label="The screen">
      <nav aria-label="Components on this screen">
        <ul>
          {parts.map(({ name, path, title }) => (
            <li key={name}>
              <Link
                to={path}
                onPointerEnter={() => setShown(name)}
                onPointerLeave={() => setShown(null)}
                onFocus={() => setShown(name)}
                onBlur={() => setShown(null)}
              >
                {title}
              </Link>
            </li>
          ))}
        </ul>
        {dithered ? <DitherSwitch /> : null}
      </nav>
      <div ref={screen}>
        {versions.map(({ slot, framework }) => (
          <div key={slot} data-version={framework}>
            <ItemView
              item={kit}
              view={view}
              props={LIVE}
              framework={framework}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
