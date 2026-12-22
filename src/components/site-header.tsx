import { Link, useLocation } from "@tanstack/react-router";
import { site } from "@/lib/site";
import { DocsMenu } from "./docs/shell";
import { Search } from "./docs/search";
import { ThemeToggle } from "./theme-toggle";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 1254 1254" aria-hidden="true" className={className}>
      <g fill="currentColor">
        <path d="M870 412 L869 697 L739 771 L916 877 L1071 788 L1070 527 Z" />
        <path d="M626 150 L183 403 L183 722 L372 846 L372 514 L626 371 L627 505 L410 629 L410 842 L783 1073 L920 995 L919 902 L470 633 L630 540 L830 658 L830 266 Z" />
      </g>
    </svg>
  );
}

export function SiteHeader() {
  const pathname = useLocation({ select: (location) => location.pathname });
  const inDocs = /^\/docs(\/|$)/.test(pathname);
  const inComponents = /^\/docs\/components(\/|$)/.test(pathname);
  return (
    <header className="site-header">
      <a href="#content" className="skip">
        Skip to the content
      </a>
      {inDocs ? <DocsMenu /> : null}
      <Link
        to="/"
        aria-label="Brick UI home"
        className="inline-flex items-center gap-2 text-base font-semibold tracking-tight"
      >
        <LogoMark className="size-7" />
        <span className="max-sm:sr-only">
          brick<span className="text-gopher-ink">.</span>ui
        </span>
      </Link>
      <nav aria-label="Main">
        <Link
          to="/docs/$"
          params={{ _splat: "installation" }}
          data-current={(inDocs && !inComponents) || undefined}
        >
          Docs
        </Link>
        <Link
          to="/docs/$"
          params={{ _splat: "components" }}
          data-current={inComponents || undefined}
        >
          Components
        </Link>
      </nav>
      <div className="ml-auto flex items-center gap-2 sm:gap-3">
        <Search />
        <a
          href={site.repo}
          className="text-muted-foreground transition-colors hover:text-foreground max-sm:hidden"
        >
          GitHub
        </a>
        <ThemeToggle />
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-6 text-sm text-muted-foreground sm:px-6">
        <p>
          MIT licensed. From the makers of{" "}
          <a className="link" href="https://www.brickkit.dev">
            Brick
          </a>
          , the backend framework for Effect.
        </p>
        <nav aria-label="Footer" className="flex gap-5">
          <a className="hover:text-foreground" href="/llms.txt">
            llms.txt
          </a>
          <a className="hover:text-foreground" href={site.repo}>
            GitHub
          </a>
        </nav>
      </div>
    </footer>
  );
}
