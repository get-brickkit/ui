import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { seo } from "@/lib/seo";

const FIRST = "/docs/installation";

/*
 * Hosts that read `public/_redirects` never serve this page. On the others the
 * refresh tag does the same.
 */
export const Route = createFileRoute("/docs/")({
  head: () => {
    const head = seo({
      title: "Docs, Brick UI",
      description: "Go to the installation guide.",
      path: FIRST,
    });
    return {
      ...head,
      meta: [
        ...head.meta,
        { httpEquiv: "refresh", content: `0; url=${FIRST}` },
        { name: "robots", content: "noindex" },
      ],
    };
  },
  component: DocsHome,
});

function DocsHome() {
  const navigate = useNavigate();
  useEffect(() => {
    void navigate({
      to: "/docs/$",
      params: { _splat: "installation" },
      replace: true,
    });
  }, [navigate]);
  return (
    <main id="content" className="docs-main">
      <h1 className="text-2xl font-semibold tracking-tight">Docs</h1>
      <p className="prose mt-3">
        The docs start with{" "}
        <Link to="/docs/$" params={{ _splat: "installation" }}>
          Installation
        </Link>
        .
      </p>
    </main>
  );
}
