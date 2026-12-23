import { createFileRoute, notFound } from "@tanstack/react-router";
import { Blocks } from "@/components/docs/blocks";
import { FrameworkTabs } from "@/components/docs/framework-tabs";
import { loadPage } from "@/lib/docs";
import { loadExamplesOf } from "@/lib/examples";
import { seo } from "@/lib/seo";
import { useVersions } from "@/lib/versions";
import { Stage } from "@/kits/stage";

export const Route = createFileRoute("/kits/$name")({
  loader: async ({ params }) => {
    const pages = await loadPage(`/kits/${params.name}`);
    if (!pages) throw notFound();
    await loadExamplesOf(pages.react);
    return pages;
  },
  head: ({ loaderData: pages }) =>
    pages
      ? seo({
          title: `${pages.react.title} kit, Brick UI`,
          description: pages.react.description,
          path: pages.react.path,
        })
      : {},
  component: () => {
    const pages = Route.useLoaderData();
    return <Kit key={pages.react.path} pages={pages} />;
  },
});

function Kit({ pages }: { pages: ReturnType<typeof Route.useLoaderData> }) {
  const { title, description, item, parts, dithered } = pages.react;
  const versions = useVersions(pages);
  return (
    <main id="content" className="kit-page">
      <header>
        <h1>{title}</h1>
        <p>{description}</p>
      </header>
      <Stage
        kit={item!}
        parts={parts!}
        dithered={dithered}
        versions={versions.map(({ slot, page }) => ({
          slot,
          framework: page.framework,
        }))}
      />
      <div className="kit-body">
        <FrameworkTabs />
        {versions.map(({ slot, page }) => (
          <article
            key={slot}
            className="docs-body"
            data-version={page.framework}
          >
            <Blocks page={page} />
          </article>
        ))}
      </div>
    </main>
  );
}
