import {
  createElement,
  Suspense,
  use,
  useEffect,
  useRef,
  useState,
  type ComponentType,
} from "react";

/** Near enough to have the code by the time the section is in view. */
const MARGIN = "300px";

function Section({ code }: { code: Promise<ComponentType> }) {
  return createElement(use(code));
}

/**
 * A section that is in the HTML from the start, and whose code loads and runs
 * when the visitor comes near it. `height` holds its place when the page is
 * reached by a link and has no HTML for it yet.
 */
export function near(load: () => Promise<ComponentType>, height: string) {
  let onServer: Promise<ComponentType> | undefined;

  function Near() {
    const place = useRef<HTMLDivElement>(null);
    const [gate] = useState(() => {
      if (onServer) return { code: onServer, open: () => {} };
      let open = () => {};
      const code = new Promise<ComponentType>((resolve) => {
        open = () => resolve(load());
      });
      return { code, open };
    });
    useEffect(() => {
      const observer = new IntersectionObserver(
        ([entry]) => entry!.isIntersecting && gate.open(),
        { rootMargin: MARGIN },
      );
      observer.observe(place.current!);
      return () => observer.disconnect();
    }, [gate]);
    return (
      <div ref={place}>
        <Suspense
          fallback={<div className="section" style={{ minHeight: height }} />}
        >
          <Section code={gate.code} />
        </Suspense>
      </div>
    );
  }
  /** For the server, which then draws the section in its place in the HTML. */
  Near.preload = async () => {
    const value = await load();
    // React reads a promise that says it is fulfilled without waiting for it.
    onServer = Object.assign(Promise.resolve(value), {
      status: "fulfilled",
      value,
    });
  };
  return Near;
}
