// Adapted from the page actions and the share menu of fumadocs, by way of
// https://github.com/ncdai/chanhdai.com
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  Ellipsis,
  Link as LinkIcon,
  Share,
  X,
} from "lucide-react";
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import type { DocPage } from "@/lib/docs-types";
import { site } from "@/lib/site";
import { Button } from "~registry/react/button";
import { buttonClass } from "~registry/core/styles";
import { useInBrowser } from "~registry/react/use-now";
import {
  ChatGptIcon,
  ClaudeIcon,
  CursorIcon,
  GrokIcon,
  LinkedInIcon,
  MarkdownIcon,
  SciraIcon,
  XIcon,
} from "./brand-icons";

type Icon = ComponentType;

/** What to do with a page, and the way to the ones beside it. */
export function PageActions({ page }: { page: DocPage }) {
  return (
    <div className="page-actions">
      <div className="split">
        <CopyPage key={page.markdown} path={page.markdown} />
        <OpenMenu path={page.markdown} />
      </div>
      <ShareMenu page={page} />
      <Move to={page.previous} label="Previous page" icon={<ArrowLeft />} />
      <Move to={page.next} label="Next page" icon={<ArrowRight />} />
    </div>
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

const COPY = {
  idle: { icon: <Copy aria-hidden="true" />, says: null },
  copied: { icon: <Check aria-hidden="true" />, says: "Copied" },
  failed: { icon: <X aria-hidden="true" />, says: "Could not copy" },
};

/** Safari only lets a page write right after a press, so it gets the text as a promise. */
async function copyText(path: string) {
  const text = fetch(path).then(async (response) => {
    if (!response.ok) throw new Error(String(response.status));
    return new Blob([await response.text()], { type: "text/plain" });
  });
  await navigator.clipboard.write([new ClipboardItem({ "text/plain": text })]);
}

function CopyPage({ path }: { path: string }) {
  const [state, setState] = useState<keyof typeof COPY>("idle");
  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 1500);
    return () => clearTimeout(timer);
  }, [state]);
  return (
    <>
      <Button
        data-state={state}
        onClick={() =>
          void copyText(path).then(
            () => setState("copied"),
            () => setState("failed"),
          )
        }
      >
        {COPY[state].icon}
        Copy page
      </Button>
      <span role="status" className="sr-only">
        {COPY[state].says}
      </span>
    </>
  );
}

function OpenMenu({ path }: { path: string }) {
  const markdown = new URL(path, site.url).href;
  const q = `Read ${markdown}, I want to ask questions about it.`;
  const ask = (address: string, query: Record<string, string>) =>
    `${address}?${new URLSearchParams(query)}`;
  const options: Array<[title: string, href: string, icon: Icon]> = [
    // The file beside this page, which is there on any copy of the site.
    ["View as Markdown", path, MarkdownIcon],
    [
      "Open in ChatGPT",
      ask("https://chatgpt.com/", { hints: "search", q }),
      ChatGptIcon,
    ],
    ["Open in Claude", ask("https://claude.ai/new", { q }), ClaudeIcon],
    [
      "Open in Cursor",
      ask("https://cursor.com/link/prompt", { text: q }),
      CursorIcon,
    ],
    ["Open in Grok", ask("https://grok.com/", { q }), GrokIcon],
    ["Open in Scira AI", ask("https://scira.ai/", { q }), SciraIcon],
  ];
  return (
    <Menu>
      <MenuTrigger
        aria-label="More ways to read this page"
        className={buttonClass("outline", "icon")}
      >
        <ChevronDown aria-hidden="true" />
      </MenuTrigger>
      <MenuContent align="end" sideOffset={4} className="menu">
        {options.map(([title, href, icon]) => (
          <OutsideItem key={title} href={href} icon={icon}>
            {title}
          </OutsideItem>
        ))}
      </MenuContent>
    </Menu>
  );
}

function OutsideItem({
  href,
  icon: Mark,
  children,
}: {
  href: string;
  icon: Icon;
  children: string;
}) {
  return (
    <MenuItem
      render={<a href={href} target="_blank" rel="noopener noreferrer" />}
    >
      <Mark />
      {children}
    </MenuItem>
  );
}

function ShareMenu({ page }: { page: DocPage }) {
  const inBrowser = useInBrowser();
  const [label, setLabel] = useState("Copy link");
  const url = new URL(page.path, site.url);
  if (page.framework !== "react") {
    url.searchParams.set("framework", page.framework);
  }
  const link = encodeURIComponent(url.href);
  // The menu closes when this is done, so the item can say how it went.
  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(url.href);
      setLabel("Copied");
    } catch {
      setLabel("Could not copy");
    }
    await new Promise((done) => setTimeout(done, 1200));
  };
  return (
    <Menu onOpenChange={(open) => open && setLabel("Copy link")}>
      <MenuTrigger
        aria-label="Share this page"
        className={buttonClass("outline", "icon")}
      >
        <Share aria-hidden="true" />
      </MenuTrigger>
      <MenuContent align="end" sideOffset={4} className="menu">
        <MenuItem onSelect={copyLink}>
          <LinkIcon aria-hidden="true" />
          <span aria-live="polite">{label}</span>
        </MenuItem>
        <OutsideItem
          href={`https://x.com/intent/tweet?url=${link}`}
          icon={XIcon}
        >
          Share on X
        </OutsideItem>
        <OutsideItem
          href={`https://www.linkedin.com/sharing/share-offsite?url=${link}`}
          icon={LinkedInIcon}
        >
          Share on LinkedIn
        </OutsideItem>
        {inBrowser && "share" in navigator ? (
          <MenuItem
            onSelect={() => {
              // Closing the browser's own list counts as an error.
              navigator
                .share({ title: page.title, url: url.href })
                .catch(() => {});
            }}
          >
            <Ellipsis aria-hidden="true" />
            Other app
          </MenuItem>
        ) : null}
      </MenuContent>
    </Menu>
  );
}
