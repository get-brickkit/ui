import { useEffect, useRef, useState } from "react";
import { useRunning } from "@/home/use-running";
import { loadScreen, type Screen } from "./screens";

/** How wide the screen thinks it is. On a phone it stacks its panels. */
const WIDE = 1320;
const NARROW = 900;

/**
 * The real screen of a kit, smaller. It loads when it comes near, and moves
 * only while somebody can see it.
 */
export function Picture({ kit }: { kit: string }) {
  const box = useRef<HTMLDivElement>(null);
  const { running } = useRunning(box);
  const [View, setView] = useState<Screen | null>(null);
  const [size, setSize] = useState({ width: WIDE, scale: 1 });

  useEffect(() => {
    const near = new IntersectionObserver(
      ([entry]) => {
        if (!entry!.isIntersecting) return;
        near.disconnect();
        void loadScreen(kit).then((screen) => setView(() => screen));
      },
      { rootMargin: "600px" },
    );
    near.observe(box.current!);
    const fit = new ResizeObserver(([entry]) => {
      const { width: room } = entry!.contentRect;
      const width = innerWidth < 700 ? NARROW : WIDE;
      setSize({ width, scale: room / width });
    });
    fit.observe(box.current!);
    return () => {
      near.disconnect();
      fit.disconnect();
    };
  }, [kit]);

  return (
    <div ref={box} className="kit-picture" aria-hidden="true" inert>
      {View ? (
        <div style={{ width: size.width, scale: `${size.scale}` }}>
          <View paused={!running} className="rounded-none border-0" />
        </div>
      ) : null}
    </div>
  );
}
