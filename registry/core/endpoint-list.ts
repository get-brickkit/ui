import type { ApiGroup } from "./api";

const wordsOf = (query: string) =>
  query.toLowerCase().split(/\s+/).filter(Boolean);

/** The endpoints whose method, path, title or group have every word. */
export function findEndpoints(
  groups: readonly ApiGroup[],
  query: string,
): ApiGroup[] {
  const words = wordsOf(query);
  if (words.length === 0) return [...groups];
  return groups
    .map((group) => ({
      ...group,
      endpoints: group.endpoints.filter(({ method, path, title }) => {
        const text = `${method} ${path} ${title} ${group.title}`.toLowerCase();
        return words.every((word) => text.includes(word));
      }),
    }))
    .filter(({ endpoints }) => endpoints.length > 0);
}

export type TextPiece = { text: string; found: boolean };

/** A text in pieces, with what was searched for apart. */
export function markFound(text: string, query: string): TextPiece[] {
  const words = wordsOf(query);
  const lower = text.toLowerCase();
  // Some letters get longer in lower case, and the places would not fit.
  if (words.length === 0 || lower.length !== text.length) {
    return [{ text, found: false }];
  }
  const found = Array.from({ length: text.length }, () => false);
  for (const word of words) {
    for (
      let at = lower.indexOf(word);
      at >= 0;
      at = lower.indexOf(word, at + 1)
    ) {
      found.fill(true, at, at + word.length);
    }
  }
  const pieces: TextPiece[] = [];
  for (const [index, is] of found.entries()) {
    const last = pieces.at(-1);
    if (last?.found === is) last.text += text[index]!;
    else pieces.push({ text: text[index]!, found: is });
  }
  return pieces;
}

const MOVES: Record<string, (at: number, count: number) => number> = {
  ArrowDown: (at, count) => Math.min(at + 1, count - 1),
  ArrowUp: (at) => at - 1,
  Home: () => 0,
  End: (_, count) => count - 1,
};

/**
 * Lets the arrow keys walk from the search into the endpoints and back, and
 * Enter in the search open the only endpoint that was found.
 * Returns what takes the keys away again.
 */
export function walkEndpoints(root: HTMLElement): () => void {
  const listen = (event: KeyboardEvent) => {
    const { key, altKey, ctrlKey, metaKey, shiftKey } = event;
    const move = Object.hasOwn(MOVES, key) ? MOVES[key] : undefined;
    if (altKey || ctrlKey || metaKey || shiftKey) return;
    const search = root.querySelector("input");
    const all = [...root.querySelectorAll<HTMLElement>("[data-endpoint]")];
    if (key === "Enter" && event.target === search) {
      // Enter also ends a word that is written with an input method.
      if (!event.isComposing && search?.value.trim() && all.length === 1) {
        event.preventDefault();
        all[0]!.click();
      }
      return;
    }
    if (!move) return;
    const at = all.indexOf(document.activeElement as HTMLElement);
    // In the search, only the way down leads out of it.
    if (at < 0 && (document.activeElement !== search || key !== "ArrowDown")) {
      return;
    }
    event.preventDefault();
    const to = move(at, all.length);
    (to < 0 ? search : all[to])?.focus();
  };
  root.addEventListener("keydown", listen);
  return () => root.removeEventListener("keydown", listen);
}
