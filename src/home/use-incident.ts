import { useEffect, useState, type RefObject } from "react";
import { start, tick, TICK_MS } from "./incident";

/** Made once, so the server and the first client render draw the same wall. */
const FIRST = start(7);

/**
 * The incident, moved on while somebody can see it: not in a hidden tab, not
 * with the wall off screen, and not from the start under reduced motion.
 */
export function useIncident(wall: RefObject<HTMLElement | null>) {
  const [incident, setIncident] = useState(FIRST);
  const [playing, setPlaying] = useState(true);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPlaying(false);
    }
  }, []);

  useEffect(() => {
    if (!playing || !wall.current) return;
    let timer: ReturnType<typeof setInterval> | undefined;
    let onScreen = true;
    const update = () => {
      clearInterval(timer);
      timer =
        onScreen && !document.hidden
          ? setInterval(() => setIncident(tick), TICK_MS)
          : undefined;
    };
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry!.isIntersecting;
      update();
    });
    observer.observe(wall.current);
    document.addEventListener("visibilitychange", update);
    return () => {
      clearInterval(timer);
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, [playing, wall]);

  return { incident, setIncident, playing, setPlaying };
}
