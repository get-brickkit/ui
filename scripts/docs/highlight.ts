import { createCssVariablesTheme, createHighlighter } from "shiki";

const LANGUAGES = ["tsx", "ts", "json", "css", "bash", "html", "md"] as const;

const highlighter = await createHighlighter({
  themes: [createCssVariablesTheme({ name: "brick", variablePrefix: "--t-" })],
  langs: [...LANGUAGES],
});

/** Highlighted code as spans with a class per kind of word. See app.css. */
export function highlight(code: string, language: string): string {
  const lang = LANGUAGES.find((each) => each === language);
  if (!lang) throw new Error(`No highlighting for ${language}.`);
  const html = highlighter.codeToHtml(code.replace(/\n$/, ""), {
    lang,
    theme: "brick",
  });
  return (
    html
      .replace(/^<pre[^>]*><code>/, "")
      .replace(/<\/code><\/pre>$/, "")
      .replaceAll(/ style="color:var\(--t-token-([a-z-]+)\)"/g, ' class="t-$1"')
      .replaceAll(/ style="color:var\(--t-foreground\)"/g, "")
      // Lines are blocks, so the line breaks between them would show twice.
      .replaceAll('</span>\n<span class="line">', '</span><span class="line">')
  );
}

export const languageOf = (file: string) =>
  /\.(\w+)$/.exec(file)?.[1]?.replace("mts", "ts") ?? "bash";
