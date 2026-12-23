import { createFileRoute, notFound } from "@tanstack/react-router";
import { useState } from "react";
import { Blocks } from "@/components/docs/blocks";
import { FrameworkTabs } from "@/components/docs/framework-tabs";
import { OnThisPage, PageFoot, PageHead } from "@/components/docs/shell";
import { framework } from "@/lib/choice";
import { loadPage } from "@/lib/docs";
import type { DocPage, Framework } from "@/lib/docs-types";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/docs/$")({
  loader: async ({ params }) => {
    const pages = await loadPage(`/docs/${params._splat ?? ""}`);
    if (!pages) throw notFound();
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

/**
 * What the page draws. The server does not know the choice, so its HTML has
 * both versions and CSS hides one. After that there is one, which keeps its
 * place and its state when the choice changes.
 */
function useVersions(
  pages: Record<Framework, DocPage>,
): Array<{ slot: Framework; page: DocPage }> {
  const chosen = framework.useKnown();
  const [slot, setSlot] = useState(chosen);
  if (chosen && !slot) setSlot(chosen);
  if (!pages.react.versions) return [{ slot: "react", page: pages.react }];
  return chosen
    ? [{ slot: slot ?? chosen, page: pages[chosen] }]
    : framework.options.map((each) => ({ slot: each, page: pages[each] }));
}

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
