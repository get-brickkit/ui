import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerTitle,
  DrawerTrigger,
} from "@ui-sdk/react/drawer";
import { Link, useLocation } from "@tanstack/react-router";
import { ArrowLeft, ArrowRight, Menu, PanelLeft, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { framework } from "@/lib/choice";
import { nav } from "@/lib/nav";
import type { DocPage, Heading } from "@/lib/docs-types";
import { Button } from "~registry/react/button";
import { Segmented } from "~registry/react/choice";
import { buttonClass } from "~registry/core/styles";

export function DocsShell({ children }: { children: ReactNode }) {
  const [closed, setClosed] = useState(false);
  const address = useLocation({ select: ({ href }) => href });
  useEffect(() => framework.follow(), [address]);
  return (
    <div className="docs" data-sidebar={closed ? "closed" : "open"}>
      <aside className="sidebar" aria-label="Docs">
        <div className="sidebar-toggle">
          <Button
            variant="ghost"
            size="icon"
            aria-label={closed ? "Show the sidebar" : "Hide the sidebar"}
            aria-expanded={!closed}
            onClick={() => setClosed(!closed)}
          >
            <PanelLeft aria-hidden="true" />
          </Button>
        </div>
        {closed ? null : <DocsNav />}
      </aside>
      {children}
    </div>
  );
}

function DocsNav({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Docs pages" className="docs-nav">
      {nav.map((group) => (
        <div key={group.title}>
          <h2>{group.title}</h2>
          <ul>
            {group.pages.map((page) => (
              <li key={page.path}>
                <Link
                  to={page.path}
                  activeOptions={{ exact: true }}
                  activeProps={{ "aria-current": "page" }}
                  {...(onNavigate ? { onClick: onNavigate } : {})}
                >
                  {page.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** The sidebar as a drawer, for small screens. */
export function DocsMenu() {
  const [open, setOpen] = useState(false);
  return (
    <Drawer side="left" open={open} onOpenChange={(next) => setOpen(next)}>
      <DrawerTrigger
        className={`${buttonClass("ghost", "icon")} lg:hidden`}
        aria-label="Docs pages"
      >
        <Menu aria-hidden="true" />
      </DrawerTrigger>
      <DrawerBackdrop className="fixed inset-0 z-50 bg-black/40" />
      <DrawerContent className="z-50 h-full w-72 max-w-[85vw] overflow-y-auto border-r border-border bg-background px-3 pb-8 text-foreground outline-none">
        <div className="flex h-14 items-center justify-between pl-3">
          <DrawerTitle className="text-sm font-medium">Docs</DrawerTitle>
          <DrawerClose
            className={buttonClass("ghost", "icon")}
            aria-label="Close"
          >
            <X aria-hidden="true" />
          </DrawerClose>
        </div>
        <DocsNav onNavigate={() => setOpen(false)} />
      </DrawerContent>
    </Drawer>
  );
}

export function PageHead({ page }: { page: DocPage }) {
  return (
    <header className="page-head">
      <h1>{page.title}</h1>
      <p>{page.description}</p>
      <div>
        <CopyPage path={page.markdown} />
        <Move to={page.previous} label="Previous page" icon={<ArrowLeft />} />
        <Move to={page.next} label="Next page" icon={<ArrowRight />} />
        <span className="sm:ml-auto">
          <Segmented
            label="Framework"
            value={framework.use()}
            onValueChange={framework.set}
            options={[
              ["react", "React"],
              ["effect", "Effect"],
            ]}
          />
        </span>
      </div>
    </header>
  );
}

function Move({
  to,
  label,
  icon,
}: {
  to: DocPage["next"];
  label: string;
  icon: ReactNode;
}) {
  return to ? (
    <Link
      to={to.path}
      aria-label={`${label}: ${to.title}`}
      title={to.title}
      className={buttonClass("outline", "icon")}
    >
      {icon}
    </Link>
  ) : null;
}

const COPY_RESULT = { copied: "Copied", failed: "Not copied" };

function CopyPage({ path }: { path: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 2000);
    return () => clearTimeout(timer);
  }, [state]);
  const copy = async () => {
    try {
      const response = await fetch(path);
      if (!response.ok) throw new Error(String(response.status));
      await navigator.clipboard.writeText(await response.text());
      setState("copied");
    } catch {
      setState("failed");
    }
  };
  return (
    <>
      <Button className="min-w-24" onClick={() => void copy()}>
        {state === "idle" ? "Copy page" : COPY_RESULT[state]}
      </Button>
      <span role="status" className="sr-only">
        {state === "idle" ? null : COPY_RESULT[state]}
      </span>
      <a href={path} className={buttonClass("ghost", "sm")}>
        Markdown
      </a>
    </>
  );
}

/** The headings, with the one being read marked. */
export function OnThisPage({ headings }: { headings: Heading[] }) {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    const mark = () => {
      const passed = headings.filter(({ id }) => {
        const heading = document.getElementById(id);
        return heading !== null && heading.getBoundingClientRect().top < 140;
      });
      const atEnd =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 4;
      setActive((atEnd ? headings.at(-1) : passed.at(-1))?.id ?? null);
    };
    mark();
    document.addEventListener("scroll", mark, { passive: true });
    return () => document.removeEventListener("scroll", mark);
  }, [headings]);
  if (headings.length === 0) return <div className="toc" />;
  return (
    <nav aria-label="On this page" className="toc">
      <h2>On this page</h2>
      <ul>
        {headings.map(({ id, text, level }) => (
          <li key={id} data-level={level}>
            <a
              href={`#${id}`}
              aria-current={id === active ? "true" : undefined}
            >
              {text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function PageFoot({ page }: { page: DocPage }) {
  return (
    <nav aria-label="Next pages" className="page-foot">
      {page.previous ? (
        <Link to={page.previous.path}>
          <span>Previous</span>
          {page.previous.title}
        </Link>
      ) : (
        <span />
      )}
      {page.next ? (
        <Link to={page.next.path} className="text-right">
          <span>Next</span>
          {page.next.title}
        </Link>
      ) : null}
    </nav>
  );
}
