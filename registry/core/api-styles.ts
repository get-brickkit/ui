/** What a piece of code is, which decides its colour. */
export type CodeKind = "keyword" | "string" | "name" | "number";

/** The method is a word, so its colour only helps to find it. */
const METHOD: Record<string, string> = {
  GET: "text-brick-good",
  POST: "text-(--brick-code-name)",
  PUT: "text-(--brick-code-number)",
  PATCH: "text-brick-waiting",
  DELETE: "text-destructive",
};
export const methodClass = (method: string): string =>
  METHOD[method] ?? "text-muted-foreground";

/**
 * dithercn's blue and purple as text. They come a little closer to the text
 * colour, which makes them readable in light and in dark.
 */
export const CODE_COLOURS =
  "[--brick-code-name:color-mix(in_oklab,var(--dither-color-blue)_78%,var(--foreground))] [--brick-code-number:color-mix(in_oklab,var(--dither-color-purple)_78%,var(--foreground))]";

export const TOKEN: Record<CodeKind, string> = {
  keyword: "text-destructive",
  string: "text-brick-good",
  name: "text-(--brick-code-name)",
  number: "text-(--brick-code-number)",
};

/** A field that is marked in code and in a body. */
export const markedClass =
  "transition-colors duration-100 data-marked:bg-primary/20 motion-reduce:transition-none";

/** A quiet press inside a line of text. */
export const LINK =
  "cursor-pointer text-xs leading-5 text-muted-foreground underline underline-offset-4 outline-none hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring pointer-coarse:py-2.5";

export const barClass =
  "flex h-12 shrink-0 items-center gap-2.5 border-b border-border pr-3 pl-5";
export const SCROLLS =
  "[scrollbar-color:var(--border)_transparent] [scrollbar-width:thin]";
