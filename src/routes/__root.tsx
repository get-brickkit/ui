import mono from "@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2?url";
import sans from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url";
import {
  createRootRoute,
  HeadContent,
  Outlet,
  Scripts,
} from "@tanstack/react-router";
import { BuiltWith } from "@/components/brick-mark";
import { SiteFooter, SiteHeader } from "@/components/site-header";
import { themeScript } from "@/components/theme-toggle";
import { choiceScript, headingScript, macScript } from "@/lib/choice";
import { site } from "@/lib/site";
import appCss from "@/styles/app.css?url";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { property: "og:site_name", content: site.name },
      { property: "og:type", content: "website" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      // Text in another font has other lines, and the page would move.
      ...[sans, mono].map((href) => ({
        rel: "preload",
        as: "font",
        type: "font/woff2",
        href,
        crossOrigin: "anonymous" as const,
      })),
      { rel: "icon", type: "image/svg+xml", href: "/brand/logo.svg" },
    ],
  }),
  component: Root,
});

function Root() {
  return (
    // The scripts below change this element before React sees the page.
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script dangerouslySetInnerHTML={{ __html: choiceScript }} />
        <script dangerouslySetInnerHTML={{ __html: macScript }} />
        {/*
         * Our own Umami counts page views, without cookies, and only on the
         * real site. Not in `head()`: the router would start it again on every
         * page, and each start counts.
         */}
        <script
          defer
          src="https://unami.rega.run/script.js"
          data-website-id="2eff1747-f016-44e1-9035-ffaa8e6cfe5f"
          data-domains={new URL(site.url).hostname}
        />
      </head>
      <body className="flex min-h-svh flex-col">
        <SiteHeader />
        <Outlet />
        <SiteFooter />
        <BuiltWith />
        <script dangerouslySetInnerHTML={{ __html: headingScript }} />
        <Scripts />
      </body>
    </html>
  );
}
