import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@ui-sdk/react/command";
import {
  Dialog,
  DialogBackdrop,
  DialogContent,
  DialogTitle,
} from "@ui-sdk/react/dialog";
import { useNavigate } from "@tanstack/react-router";
import { Search as SearchIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { framework as frameworkChoice } from "@/lib/choice";
import type { Framework, SearchEntry } from "@/lib/docs-types";
import { KbdGroup } from "~registry/react/kbd";

type Hit = { value: string; title: string; detail: string };

/** Titles that fit come first, then headings, descriptions and the text. */
export function findHits(entries: SearchEntry[], query: string): Hit[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const fits = (text: string) =>
    words.every((word) => text.toLowerCase().includes(word));
  const titles: Hit[] = [];
  const headings: Hit[] = [];
  const texts: Hit[] = [];
  const bodies: Hit[] = [];
  for (const entry of entries) {
    const { path, title, group, description, headings: all } = entry;
    const page = { value: path, title, detail: group };
    if (words.length === 0 || fits(title)) titles.push(page);
    else if (fits(`${title} ${description}`)) texts.push(page);
    else if (fits(entry.body)) bodies.push(page);
    if (words.length === 0) continue;
    for (const { id, text, body } of all) {
      const hit = { value: `${path}#${id}`, title: text, detail: title };
      if (fits(text) || (fits(`${title} ${text}`) && !fits(title))) {
        headings.push(hit);
      } else if (fits(body)) {
        bodies.push(hit);
      }
    }
  }
  return [...titles, ...headings, ...texts, ...bodies].slice(0, 20);
}

export function Search() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const framework = frameworkChoice.use();
  const [loaded, setLoaded] = useState<
    Partial<Record<Framework, SearchEntry[]>>
  >({});
  const entries = loaded[framework];
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // A component on the page has the same shortcut, and took it.
      if (event.defaultPrevented) return;
      const target = event.target as HTMLElement;
      const typing =
        target.isContentEditable ||
        /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName);
      const combo =
        event.key.toLowerCase() === "k" && (event.metaKey || event.ctrlKey);
      if (combo || (event.key === "/" && !typing)) {
        event.preventDefault();
        setOpen(true);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!open || entries) return;
    let current = true;
    setFailed(false);
    fetch(`/search-${framework}.json`)
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json() as Promise<SearchEntry[]>;
      })
      .then(
        (all) =>
          current && setLoaded((before) => ({ ...before, [framework]: all })),
        () => current && setFailed(true),
      );
    return () => {
      current = false;
    };
  }, [open, entries, framework]);

  const hits = entries ? findHits(entries, query) : [];
  return (
    <>
      <button
        type="button"
        className="search-button"
        aria-keyshortcuts="Meta+K Control+K /"
        onClick={() => setOpen(true)}
      >
        <SearchIcon aria-hidden="true" className="size-4" />
        <span className="max-md:sr-only">Search</span>
        <span className="sr-only">the docs</span>
        <KbdGroup
          keys={["mod", "k"]}
          silent
          className="ml-auto max-md:hidden"
        />
      </button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) setQuery("");
        }}
      >
        <DialogBackdrop className="fixed inset-0 z-50 bg-black/40" />
        <DialogContent className="search-dialog">
          <DialogTitle className="sr-only">Search the docs</DialogTitle>
          <Command
            // The list below is already searched, over headings too.
            filter={false}
            query={query}
            onQueryChange={setQuery}
            onAction={(value) => {
              setOpen(false);
              setQuery("");
              const [to = "/", hash] = value.split("#");
              void navigate({ to, ...(hash ? { hash } : {}) });
            }}
          >
            <CommandInput
              aria-label="Search the docs"
              placeholder="Search the docs"
              className="search-input"
            />
            <CommandEmpty className="text-center text-sm text-muted-foreground data-empty:px-4 data-empty:py-8">
              {failed
                ? "Search could not be loaded. Close this and try again."
                : entries
                  ? `Nothing found for "${query}".`
                  : "Loading"}
            </CommandEmpty>
            <CommandList className="max-h-80 overflow-y-auto p-1.5">
              {hits.map((hit) => (
                <CommandItem
                  key={hit.value}
                  value={hit.value}
                  className="search-item"
                >
                  <span className="min-w-0 truncate">{hit.title}</span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {hit.detail}
                  </span>
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </DialogContent>
      </Dialog>
    </>
  );
}
