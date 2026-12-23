import { createFileRoute, notFound } from "@tanstack/react-router";
import { Blocks } from "@/components/docs/blocks";
import { FrameworkTabs } from "@/components/docs/framework-tabs";
import { OnThisPage, PageFoot, PageHead } from "@/components/docs/shell";
import { framework } from "@/lib/choice";
import { loadPage } from "@/lib/docs";
import type { DocPage, Framework } from "@/lib/docs-types";
import { loadExamplesOf } from "@/lib/examples";
import { seo } from "@/lib/seo";
import { useVersions } from "@/lib/versions";

export const Route = createFileRoute("/docs/$")({
  loader: async ({ params }) => {
    const pages = await loadPage(`/docs/${params._splat ?? ""}`);
    if (!pages) throw notFound();
    await loadExamplesOf(pages.react);
    return pages;
  },
  head: ({ loaderData: pages }) =>
    pages
      ? seo({
          title: `${pages.react.title}, Brick UI`,
          description: pages.react.description,
          path: pages.react.path,
        })
      : {},
  component: () => {
    const pages = Route.useLoaderData();
    return <DocsPage key={pages.react.path} pages={pages} />;
  },
});

function DocsPage({ pages }: { pages: Record<Framework, DocPage> }) {
  const versions = useVersions(pages);
  const page = pages[framework.use()];
  return (
    <>
      <main id="content" className="docs-main">
        <PageHead page={page} />
        {page.versions ? <FrameworkTabs /> : null}
        {versions.map((each) => (
          <article
            key={each.slot}
            className="docs-body"
            data-version={page.versions ? each.page.framework : undefined}
          >
            <Blocks page={each.page} />
          </article>
        ))}
        <PageFoot page={page} />
      </main>
      {versions.map((each) => (
        <OnThisPage
          key={each.slot}
          headings={each.page.headings}
          version={page.versions ? each.page.framework : undefined}
        />
      ))}
    </>
  );
}
