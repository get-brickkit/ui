import { Link } from "@tanstack/react-router";
import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";

/** Has the height of what comes into it, which loads when somebody is near. */
export function Box({
  name,
  items = {},
  children,
}: {
  name: string;
  /** The components in it that have a page to go to, with their titles. */
  items?: Record<string, string>;
  children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
        setNear(true);
        observer.disconnect();
      },
      { rootMargin: "600px" },
    );
    observer.observe(root.current!);
    return () => observer.disconnect();
  }, []);
  const links = Object.entries(items);
  return (
    <div ref={root} className="box" data-box={name}>
      <div>{near ? <Suspense>{children}</Suspense> : null}</div>
      {links.length > 0 ? (
        <p>
          {links.map(([item, title]) => (
            <Link
              key={item}
              to="/docs/$"
              params={{ _splat: `components/${item}` }}
            >
              {title}
            </Link>
          ))}
        </p>
      ) : null}
    </div>
  );
}
