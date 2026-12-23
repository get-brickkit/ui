import { Link, useLocation } from "@tanstack/react-router";
import { Heart } from "lucide-react";
import { kits, nav } from "@/lib/nav";
import { site } from "@/lib/site";
import { DocsMenu } from "./docs/shell";
import { Search } from "./docs/search";
import { ThemeToggle } from "./theme-toggle";

function LogoMark() {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
      aria-hidden="true"
      className="size-5"
    >
      <path d="M2 8.2 12 3l6 3.2v5.6L8 17l-6-3.2V8.2Zm0 0L8 11.4m0 0V17m0-5.6 10-5.2" />
    </svg>
  );
}

const hasComponents = nav.some((group) => group.title === "Components");

export function SiteHeader() {
  const pathname = useLocation({ select: (location) => location.pathname });
  const inDocs = /^\/docs(\/|$)/.test(pathname);
  const inKits = /^\/kits(\/|$)/.test(pathname);
  const inComponents = /^\/docs\/components(\/|$)/.test(pathname);
  return (
    <header className="site-header">
      <a href="#content" className="skip">
        Skip to the content
      </a>
      {inDocs ? <DocsMenu /> : null}
      <Link to="/" aria-label="Brick UI home" className="home">
        <LogoMark />
        <span className="max-sm:sr-only">Brick UI</span>
      </Link>
      <nav aria-label="Main">
        {hasComponents ? (
          <Link
            to="/docs/$"
            params={{ _splat: "components" }}
            data-current={inComponents || undefined}
          >
            Components
          </Link>
        ) : null}
        <Link to="/kits" data-current={inKits || undefined}>
          Kits
        </Link>
        <Link
          to="/docs/$"
          params={{ _splat: "installation" }}
          data-current={(inDocs && !inComponents) || undefined}
        >
          Docs
        </Link>
      </nav>
      <div className="ml-auto flex items-center gap-2 max-[430px]:gap-1 sm:gap-3">
        <Search />
        <a
          href={site.repo}
          className="text-muted-foreground transition-colors hover:text-foreground max-md:hidden"
        >
          GitHub
        </a>
        <a href={site.sponsor} className="sponsor">
          <Heart aria-hidden="true" className="size-3.5" />
          <span className="max-sm:sr-only">Sponsor</span>
        </a>
        <ThemeToggle />
      </div>
    </header>
  );
}

const COMPONENTS = "/docs/components";

type FooterLink = readonly [title: string, to: string, hash?: string];

/** One row: a component is found through its group. */
const COLUMNS: Array<readonly [title: string, links: FooterLink[]]> = [
  ...nav
    .filter(({ title }) => title === "Guides")
    .map(({ title, pages }) => {
      const links = pages.map((page): FooterLink => [page.title, page.path]);
      return [title, links] as const;
    }),
  [
    "Components",
    [
      ["All components", COMPONENTS],
      ...nav
        .filter(({ pages }) =>
          pages.some(({ path }) => path.startsWith(`${COMPONENTS}/`)),
        )
        .map(({ title }): FooterLink => [
          title,
          COMPONENTS,
          title.toLowerCase(),
        ]),
    ],
  ],
  [
    "Kits",
    kits.map(({ title, path }, index): FooterLink => [
      index === 0 ? "All kits" : title,
      path,
    ]),
  ],
];
const PROJECT = [
  ["GitHub", site.repo],
  ["Sponsor", site.sponsor],
  ["Brick, the backend framework", "https://www.brickkit.dev"],
  ["llms.txt", "/llms.txt"],
] as const;

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div>
        <p className="home">
          <LogoMark />
          Brick UI
        </p>
        <p>MIT licensed</p>
      </div>
      {COLUMNS.map(([name, links]) => (
        <nav key={name} aria-label={name}>
          <h2>{name}</h2>
          <ul>
            {links.map(([title, to, hash]) => (
              <li key={title}>
                <Link to={to} {...(hash ? { hash } : {})}>
                  {title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ))}
      <nav aria-label="Project">
        <h2>Project</h2>
        <ul>
          {PROJECT.map(([title, href]) => (
            <li key={href}>
              <a href={href}>{title}</a>
            </li>
          ))}
        </ul>
      </nav>
    </footer>
  );
}
