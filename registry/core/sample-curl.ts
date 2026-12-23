import type { RequestPart } from "./api-request";
import { quoteJson, revealHidden } from "./format";
import {
  hasSecret,
  plain,
  quotedText,
  secretName,
  string,
  valueTokens,
  word,
  type CodeToken,
  type SampleCall,
} from "./sample-parts";

/** For the inside of '...'. An argument cannot have a zero in it. */
const inSingle = (text: string) =>
  text.replaceAll("\0", "").replaceAll("'", `'\\''`);
const inDouble = (text: string) => text.replaceAll(/[\\"$`]/g, "\\$&");
/** For the inside of either. What nobody can see is written as its bytes. */
const inShell = (text: string, quote: string) =>
  [...text]
    .map((char) => {
      const isHidden =
        char !== "\0" && char !== "\n" && revealHidden(char) !== char;
      // Bash looks for an old command at a "!", unless it is in single quotes.
      if (char === "!" && quote === '"') return `"'!'"`;
      if (!isHidden) return quote === "'" ? inSingle(char) : inDouble(char);
      const bytes = Array.from(
        new TextEncoder().encode(char),
        (byte) => `\\x${byte.toString(16).padStart(2, "0")}`,
      );
      return `${quote}$'${bytes.join("")}'${quote}`;
    })
    .join("");

function written(parts: RequestPart[]) {
  // Single quotes keep everything, and double ones let a variable in.
  const quote =
    !hasSecret(parts) && parts.some(({ text }) => /[\\"$`!\n]/.test(text))
      ? "'"
      : '"';
  return quotedText(parts, {
    open: quote,
    close: quote,
    inside: (text) => inShell(text, quote),
    name: (secret, after) => {
      const name = secretName(secret, "upper");
      // A shell takes the letters after a name for more of the name.
      return /^\w/.test(after) ? `\${${name}}` : `$${name}`;
    },
  });
}

export function curlTokens(request: SampleCall): CodeToken[] {
  const { method, address, headers, body } = request;
  const way = { GET: "", HEAD: "--head " }[method] ?? `-X ${method} `;
  const start = [
    word("curl"),
    plain(` ${way}`),
    ...written(address),
    ...headers.flatMap(([name, parts]) => [
      plain(" \\\n  -H "),
      ...written([{ text: `${name}: ` }, ...parts]),
    ]),
  ];
  if (body === null) return start;
  if (body.kind === "text") {
    return [...start, plain(" \\\n  --data-raw "), ...written(body.parts)];
  }
  return [
    ...start,
    plain(" \\\n  -d "),
    string("'"),
    ...valueTokens(
      body.value,
      body.schema,
      {
        text: (text) => inSingle(quoteJson(text)),
        secret: (words) => string(`"'"$${secretName(words, "upper")}"'"`),
      },
      "  ",
    ),
    string("'"),
  ];
}
