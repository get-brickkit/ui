import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { Picture } from "@/kits/picture";
import { loadPage } from "@/lib/docs";
import { kits } from "@/lib/nav";
import { seo } from "@/lib/seo";

export const Route = createFileRoute("/kits/")({
  loader: async () => {
    const pages = await Promise.all(kits.map(({ path }) => loadPage(path)));
    const [all, ...each] = pages.map((page) => page?.react);
    if (!all) throw notFound();
    return {
      description: all.description,
      kits: each.map((page) => ({
        path: page!.path,
        title: page!.title,
        description: page!.description,
        item: page!.item!,
      })),
    };
  },
  head: ({ loaderData }) =>
    seo({
      title: "Kits, Brick UI",
      description: loaderData?.description ?? "",
      path: "/kits",
    }),
  component: Kits,
});

function Kits() {
  const { description, kits: all } = Route.useLoaderData();
  return (
    <main id="content" className="kits">
      <header>
        <h1>
          A whole screen <br />
          in one command
        </h1>
        <p>{description}</p>
      </header>
      {all.map(({ path, title, description: about, item }) => (
        <section key={path} className="kit">
          <Picture kit={item} />
          <h2>{title}</h2>
          {/* Its place reaches over the picture, so all of it can be pressed. */}
          <Link to={path}>
            View the kit<span className="sr-only">: {title}</span>
          </Link>
          <p>{about}</p>
        </section>
      ))}
    </main>
  );
}
