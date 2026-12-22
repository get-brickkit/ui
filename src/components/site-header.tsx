import { Link } from "@tanstack/react-router";
import { site } from "@/lib/site";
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

const navLink =
  "text-muted-foreground transition-colors hover:text-foreground data-[status=active]:text-foreground";

export function SiteHeader() {
  return (
    <header className="border-b border-border">
      <div className="frame flex min-h-16 flex-wrap items-center gap-x-6 gap-y-1 py-3 text-sm">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-base font-semibold tracking-tight"
        >
          <LogoMark className="size-7" />
          <span>
            brick<span className="text-gopher-ink">.</span>ui
          </span>
        </Link>
        <nav aria-label="Main" className="flex items-center gap-5">
          <a href="/#components" className={navLink}>
            Components
          </a>
          <a href={site.repo} className={navLink}>
            GitHub
          </a>
        </nav>
        <div className="ml-auto">
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-border">
      <div className="frame flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-6 text-sm text-muted-foreground">
        <p>
          MIT licensed. Part of{" "}
          <a className="link" href="https://www.brickkit.dev">
            Brick
          </a>
          .
        </p>
        <nav aria-label="Footer" className="flex gap-5">
          <a className={navLink} href="/llms.txt">
            llms.txt
          </a>
          <a className={navLink} href={site.repo}>
            GitHub
          </a>
        </nav>
      </div>
    </footer>
  );
}
