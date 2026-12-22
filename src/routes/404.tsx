import { createFileRoute } from "@tanstack/react-router";
import { NotFound } from "@/components/not-found";

/** Prerendered as 404.html, which static hosts serve for unknown addresses. */
export const Route = createFileRoute("/404")({
  head: () => ({
    meta: [
      { title: "Page not found, Brick UI" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: NotFound,
});
