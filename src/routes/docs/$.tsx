import { createFileRoute, notFound } from "@tanstack/react-router";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Blocks } from "@/components/docs/blocks";
import { FrameworkTabs } from "@/components/docs/framework-tabs";
import { OnThisPage, PageFoot, PageHead } from "@/components/docs/shell";
import { framework } from "@/lib/choice";
import { loadedPage, loadPage } from "@/lib/docs";
import type { DocPage } from "@/lib/docs-types";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/docs/$")({
  loader: async ({ params }) => {
    const path = `/docs/${params._splat ?? ""}`;
    // The prerendered pages are in React. In the browser, the other version is
    // here before the page is drawn. If it fails, the page asks again.
    const other =
      typeof window === "undefined" || framework.get() === "react"
        ? null
        : loadPage(path, framework.get()).catch(() => null);
    const [page] = await Promise.all([loadPage(path, "react"), other]);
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

/** The page in the version that is chosen, or in React until that is loaded. */
function useVersion(page: DocPage): { page: DocPage; failed: boolean } {
  const chosen = framework.use();
  const [, setLoads] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  const version =
    chosen === page.framework ? page : loadedPage(page.path, chosen);
  const wanted = version ? null : `${chosen} ${page.path}`;
  useEffect(() => {
    if (wanted === null) return;
    let current = true;
    loadPage(page.path, chosen).then(
      () => current && setLoads((count) => count + 1),
      () => current && setFailed(wanted),
    );
    return () => {
      current = false;
    };
  }, [wanted, chosen, page.path]);
  // The browser went to the heading in the address while the text was the one
  // for React. The other text has another length, so it goes there again.
  const late = useRef(false);
  useEffect(() => {
    late.current =
      location.hash !== "" &&
      framework.get() !== page.framework &&
      !loadedPage(page.path, framework.get());
  }, [page]);
  useLayoutEffect(() => {
    if (!late.current || !version || version === page) return;
    late.current = false;
    document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [version, page]);
  return {
    page: version ?? page,
    failed: wanted !== null && failed === wanted,
  };
}

function DocsPage() {
  const { page, failed } = useVersion(Route.useLoaderData());
  return (
    <>
      <main id="content" key={page.path} className="docs-main">
        <PageHead page={page} />
        {page.versions ? <FrameworkTabs /> : null}
        <article className="docs-body" data-framework={page.framework}>
          {failed ? (
            <p role="alert" className="prose">
              This page could not be loaded for Effect, so it is still the one
              for React. Reload it to try again.
            </p>
          ) : null}
          <Blocks page={page} />
        </article>
        <PageFoot page={page} />
      </main>
      <OnThisPage key={`toc ${page.path}`} headings={page.headings} />
    </>
  );
}
