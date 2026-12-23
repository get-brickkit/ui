import type { ApiOperation } from "./api";
import type { ApiCall } from "./api-draft";
import {
  addressParts,
  formParts,
  headerParts,
  type RequestPart,
} from "./api-request";
import { csharpTokens } from "./sample-csharp";
import { curlTokens } from "./sample-curl";
import { goTokens } from "./sample-go";
import { javaTokens } from "./sample-java";
import type { CodeToken, SampleCall } from "./sample-parts";
import { phpTokens } from "./sample-php";
import { pythonTokens } from "./sample-python";
import { rubyTokens } from "./sample-ruby";
import { rustTokens } from "./sample-rust";
import { swiftTokens } from "./sample-swift";
import { typescriptTokens } from "./sample-typescript";

/** The code for a call. Each language has a file of its own. */
const WRITERS = {
  curl: curlTokens,
  typescript: typescriptTokens,
  python: pythonTokens,
  go: goTokens,
  ruby: rubyTokens,
  php: phpTokens,
  java: javaTokens,
  csharp: csharpTokens,
  rust: rustTokens,
  swift: swiftTokens,
} satisfies Record<string, (request: SampleCall) => CodeToken[]>;

export type SampleLanguage = keyof typeof WRITERS;

export type LanguageOption = {
  value: SampleLanguage;
  label: string;
  /** What else somebody may call it. */
  keywords?: string[];
};
export const LANGUAGES: LanguageOption[] = [
  { value: "curl", label: "cURL", keywords: ["shell", "bash"] },
  {
    value: "typescript",
    label: "TypeScript",
    keywords: ["javascript", "node", "fetch"],
  },
  { value: "python", label: "Python", keywords: ["requests"] },
  { value: "go", label: "Go", keywords: ["golang"] },
  { value: "ruby", label: "Ruby" },
  { value: "php", label: "PHP" },
  { value: "java", label: "Java" },
  { value: "csharp", label: "C#", keywords: ["csharp", ".net"] },
  { value: "rust", label: "Rust", keywords: ["reqwest"] },
  { value: "swift", label: "Swift" },
];

/** The languages somebody asked for, in their order. Without any, it is all. */
export const languagesOf = (
  asked: readonly SampleLanguage[] = [],
): LanguageOption[] =>
  asked.length === 0
    ? LANGUAGES
    : [...new Set(asked)].flatMap((each) =>
        LANGUAGES.filter(({ value }) => value === each),
      );

/** The code that makes a call, in pieces. */
export function sampleTokens(
  language: SampleLanguage,
  operation: ApiOperation,
  request: ApiCall,
  server?: string,
): CodeToken[] {
  const { method, body, secrets } = operation;
  const address = addressParts(operation, request, server);
  const headers: Array<[string, RequestPart[]]> = [];
  const cookies: RequestPart[] = [];
  for (const { in: place, name, prefix, words } of secrets) {
    const secret = { text: "", secret: words };
    if (place === "cookie" && cookies.length > 0) cookies.push({ text: "; " });
    if (place === "query") {
      const glue = address.some(({ text }) => text.includes("?")) ? "&" : "?";
      address.push({ text: `${glue}${name}=` }, secret);
    } else if (place === "header") {
      headers.push([name, [{ text: prefix }, secret]]);
    } else cookies.push({ text: `${name}=` }, secret);
  }
  for (const [name, parts] of headerParts(operation, request)) {
    // There can be one such header only.
    if (name === "Cookie") {
      cookies.push(...(cookies.length > 0 ? [{ text: "; " }] : []), ...parts);
    } else headers.push([name, parts]);
  }
  if (cookies.length > 0) headers.push(["Cookie", cookies]);
  const value = request.body;
  return WRITERS[language]({
    method,
    address,
    headers,
    body:
      body === null || value === undefined
        ? null
        : body.format === "json"
          ? { kind: "json", type: body.type, value, schema: body.schema }
          : {
              kind: "text",
              type: body.type,
              parts:
                body.format === "form"
                  ? formParts(value, body.schema)
                  : // Half of a character pair cannot be sent.
                    [
                      {
                        text: String(value).replaceAll(
                          /\p{Surrogate}/gu,
                          "\ufffd",
                        ),
                      },
                    ],
            },
  });
}

/** The same as text, to copy. */
export const sampleText = (tokens: readonly CodeToken[]): string =>
  tokens.map(({ text }) => text).join("");

/** Tokens beside each other that come from the same field, together. */
export function tokenRuns(
  tokens: readonly CodeToken[],
): Array<{ mark: string | null; tokens: CodeToken[] }> {
  const runs: Array<{ mark: string | null; tokens: CodeToken[] }> = [];
  for (const token of tokens) {
    const mark = token.mark ?? null;
    const last = runs.at(-1);
    if (last && last.mark === mark) last.tokens.push(token);
    else runs.push({ mark, tokens: [token] });
  }
  return runs;
}
