import { useEffect, useState, type RefObject } from "react";

/**
 * Whether something may move: it is on screen, in a tab that shows, and
 * nobody paused it. Under reduced motion it starts paused.
 */
export function useRunning(area: RefObject<HTMLElement | null>) {
  const [playing, setPlaying] = useState(true);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPlaying(false);
    }
    let onScreen = false;
    const update = () => setSeen(onScreen && !document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry!.isIntersecting;
      update();
    });
    observer.observe(area.current!);
    document.addEventListener("visibilitychange", update);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
    };
  }, [area]);

  return { running: playing && seen, seen, playing, setPlaying };
}
