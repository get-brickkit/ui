import { createBrowserHistory, createRouter } from "@tanstack/react-router";
import { NotFound } from "@/components/not-found";
import { ANY_ADDRESS } from "@/lib/site";
import { routeTree } from "./routeTree.gen";

/**
 * React has to start with the page that the HTML has. In 404.html that is
 * `/404`, whatever the address says. Otherwise React throws the HTML away, and
 * the theme with it.
 */
function historyOf404() {
  if (typeof document === "undefined") return {};
  const page = document.querySelector<HTMLMetaElement>(
    `meta[name=${ANY_ADDRESS.name}]`,
  );
  if (!page) return {};
  const here = location.href.split("#")[0];
  return {
    history: createBrowserHistory({
      parseLocation() {
        const { pathname, search, hash, href } = location;
        const path = href.split("#")[0] === here ? page.content : pathname;
        return {
          href: path + search + hash,
          pathname: path,
          search,
          hash,
          state: history.state,
        };
      },
    }),
  };
}

export function getRouter() {
  return createRouter({
    routeTree,
    defaultPreload: "intent",
    scrollRestoration: true,
    defaultNotFoundComponent: NotFound,
    ...historyOf404(),
  });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
