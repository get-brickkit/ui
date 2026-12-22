import { site } from "./site";

/** The head tags of one page: title, description, canonical and social. */
export function seo(page: {
  title: string;
  description: string;
  path: string;
}) {
  const url = new URL(page.path, site.url).href;
  return {
    meta: [
      { title: page.title },
      { name: "description", content: page.description },
      { property: "og:title", content: page.title },
      { property: "og:description", content: page.description },
      { property: "og:url", content: url },
    ],
    links: [{ rel: "canonical", href: url }],
  };
}
