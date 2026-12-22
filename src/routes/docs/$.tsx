import { createFileRoute, notFound } from "@tanstack/react-router";
import { Blocks } from "@/components/docs/blocks";
import { OnThisPage, PageFoot, PageHead } from "@/components/docs/shell";
import { loadPage } from "@/lib/docs";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/docs/$")({
  loader: async ({ params }) => {
    const page = await loadPage(`/docs/${params._splat ?? ""}`);
    if (!page) throw notFound();
    return page;
  },
  head: ({ loaderData: page }) =>
    page
      ? seo({
          title: `${page.title}, Brick UI`,
          description: page.description,
          path: page.path,
        })
      : {},
  component: DocsPage,
});

function DocsPage() {
  const page = Route.useLoaderData();
  return (
    <>
      <main id="content" key={page.path} className="docs-main">
        <PageHead page={page} />
        <article className="docs-body">
          <Blocks page={page} />
        </article>
        <PageFoot page={page} />
      </main>
      <OnThisPage key={`toc ${page.path}`} headings={page.headings} />
    </>
  );
}
