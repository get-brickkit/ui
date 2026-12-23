import type { ApiOperation, ApiSchema } from "./api";
import type { ApiCall } from "./api-draft";
import {
  addressParts,
  formParts,
  headerParts,
  type RequestPart,
} from "./api-request";
import type { CodeKind } from "./api-styles";
import { revealHidden, type JsonValue } from "./format";

/*
 * The code for a call. It is made of small pieces with a meaning, so a view
 * gives them colours and nothing is ever HTML. A secret never gets into it.
 */

export const LANGUAGES = [
  ["curl", "cURL"],
  ["typescript", "TypeScript"],
  ["python", "Python"],
] as const;
export type SampleLanguage = (typeof LANGUAGES)[number][0];

export type CodeToken = {
  text: string;
  kind?: CodeKind;
  /** The field it comes from. */
  mark?: string;
};

// Quoting

const escaped = (char: string, language: SampleLanguage) => {
  const code = char.codePointAt(0)!;
  if (code > 0xffff && language === "python") {
    return `\\U${code.toString(16).padStart(8, "0")}`;
  }
  return Array.from(
    { length: char.length },
    (_, index) => `\\u${char.charCodeAt(index).toString(16).padStart(4, "0")}`,
  ).join("");
};
/**
 * A text between double quotes, which JSON, TypeScript and Python read alike.
 * Characters that nobody can see are written out.
 */
function quoted(text: string, language: SampleLanguage): string {
  if (revealHidden(text) === text) return JSON.stringify(text);
  const inner = [...text].map((char) =>
    revealHidden(char) === char
      ? JSON.stringify(char).slice(1, -1)
      : escaped(char, language),
  );
  return `"${inner.join("")}"`;
}
/** For the inside of '...' in a shell. An argument cannot have a zero in it. */
const inSingle = (text: string) =>
  text.replaceAll("\0", "").replaceAll("'", `'\\''`);
const inDouble = (text: string) => text.replaceAll(/[\\"$`]/g, "\\$&");
/** For the inside of either. What nobody can see is written as its bytes. */
const inShell = (text: string, quote: "'" | '"') =>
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

/** `client secret` as a variable: `CLIENT_SECRET`, `clientSecret` or `client_secret`. */
export function secretName(words: string, language: SampleLanguage): string {
  const parts = words
    .split(/[^A-Za-z\d]+|(?<=[a-z\d])(?=[A-Z])/)
    .filter(Boolean)
    .map((part) => part.toLowerCase());
  // No language has a reserved word that ends like this.
  if (
    !/^(password|passphrase|passcode|token|secret|key|credentials?)$/.test(
      parts.at(-1) ?? "",
    )
  ) {
    parts.push("secret");
  }
  if (/^\d/.test(parts[0]!)) parts.unshift("the");
  if (language === "curl") return parts.join("_").toUpperCase();
  if (language === "python") return parts.join("_");
  return parts
    .map((part, index) =>
      index === 0 ? part : part.charAt(0).toUpperCase() + part.slice(1),
    )
    .join("");
}

const PLACEHOLDER: Record<
  SampleLanguage,
  (name: string, after: string) => string
> = {
  // A shell takes the letters after a name for more of the name.
  curl: (name, after) => (/^\w/.test(after) ? `\${${name}}` : `$${name}`),
  typescript: (name) => `\${${name}}`,
  python: (name) => `{${name}}`,
};

/** Pieces of an address or a header as one text, with names in place of secrets. */
function textOf(parts: RequestPart[], language: SampleLanguage): CodeToken[] {
  const hides = parts.some((part) => part.secret !== undefined);
  // Single quotes keep everything, and double ones let a variable in.
  const single =
    language === "curl" &&
    !hides &&
    parts.some(({ text }) => /[\\"$`!\n]/.test(text));
  const inside = (text: string) => {
    if (language === "curl") return inShell(text, single ? "'" : '"');
    const inner = quoted(text, language).slice(1, -1);
    if (!hides) return inner;
    return language === "typescript"
      ? inner.replaceAll("`", "\\`").replaceAll("${", "\\${")
      : inner.replaceAll(/[{}]/g, "$&$&");
  };
  const [open, close] = single
    ? ["'", "'"]
    : hides && language === "typescript"
      ? ["`", "`"]
      : hides && language === "python"
        ? ['f"', '"']
        : ['"', '"'];
  return [
    { text: open, kind: "string" },
    ...parts
      .filter(({ text, secret }) => text !== "" || secret !== undefined)
      .map(({ text, secret, mark }, index, all): CodeToken => ({
        text:
          secret === undefined
            ? inside(text)
            : PLACEHOLDER[language](
                secretName(secret, language),
                all[index + 1]?.text ?? "",
              ),
        kind: "string",
        ...(mark === undefined ? {} : { mark }),
      })),
    { text: close, kind: "string" },
  ];
}

const fieldOf = (
  schema: ApiSchema | undefined,
  name: string,
): ApiSchema | undefined =>
  schema?.fields?.find((field) => field.name === name)?.schema ??
  schema?.alternatives
    ?.map((each) => fieldOf(each, name))
    .find((each) => each !== undefined) ??
  schema?.others;

const WORDS = { true: "True", false: "False", null: "None" };

/** A value as JSON, or as the literal of a language that looks like it. */
function valueTokens(
  value: JsonValue,
  language: SampleLanguage,
  schema: ApiSchema | undefined,
  indent: number,
  mark: string,
): CodeToken[] {
  const own = mark ? { mark } : {};
  // In a shell the JSON is already between single quotes.
  const safe = language === "curl" ? inSingle : (text: string) => text;
  if (typeof value !== "object" || value === null) {
    if (typeof value === "string" && schema?.secret) {
      const name = secretName(mark.split(".").at(-1) ?? "", language);
      return [
        language === "curl"
          ? { text: `"'"$${name}"'"`, kind: "string", ...own }
          : { text: name, ...own },
      ];
    }
    if (typeof value === "string") {
      return [{ text: safe(quoted(value, language)), kind: "string", ...own }];
    }
    const text = String(value);
    return [
      {
        text:
          language === "python" && Object.hasOwn(WORDS, text)
            ? WORDS[text as keyof typeof WORDS]
            : text,
        kind: "number",
        ...own,
      },
    ];
  }
  const inner = " ".repeat(indent + 2);
  const isList = Array.isArray(value);
  const entries = Object.entries(value);
  if (entries.length === 0) return [{ text: isList ? "[]" : "{}", ...own }];
  return [
    { text: isList ? "[" : "{" },
    ...entries.flatMap(([name, each], index): CodeToken[] => {
      const before = { text: `${index > 0 ? "," : ""}\n${inner}` };
      if (isList) {
        return [
          before,
          ...valueTokens(each, language, schema?.items, indent + 2, mark),
        ];
      }
      const at = mark ? `${mark}.${name}` : name;
      const key = safe(quoted(name, language));
      const isLeaf = typeof each !== "object" || each === null;
      return [
        before,
        {
          // Without the brackets, this name sets what the object inherits from.
          text:
            name === "__proto__" && language === "typescript"
              ? `[${key}]`
              : key,
          kind: "name",
          mark: at,
        },
        { text: ": ", ...(isLeaf ? { mark: at } : {}) },
        ...valueTokens(each, language, fieldOf(schema, name), indent + 2, at),
      ];
    }),
    { text: `\n${" ".repeat(indent)}${isList ? "]" : "}"}` },
  ];
}

const word = (text: string): CodeToken => ({ text, kind: "keyword" });
const call = (text: string): CodeToken => ({ text, kind: "name" });
const plain = (text: string): CodeToken => ({ text });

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
  const string = (parts: RequestPart[]) => textOf(parts, language);
  const has = body !== null && request.body !== undefined;
  const json = has && body.format === "json";
  const value = (indent: number) =>
    valueTokens(request.body!, language, body?.schema, indent, "");
  const written = () =>
    string(
      body?.format === "form"
        ? formParts(request.body!, body.schema)
        : [{ text: String(request.body) }],
    );

  if (language === "curl") {
    const way = { GET: "", HEAD: "--head " }[method] ?? `-X ${method} `;
    return [
      word("curl"),
      plain(` ${way}`),
      ...string(address),
      ...headers.flatMap(([name, parts]) => [
        plain(" \\\n  -H "),
        ...string([{ text: `${name}: ` }, ...parts]),
      ]),
      ...(json
        ? [
            plain(" \\\n  -d "),
            { text: "'", kind: "string" } as const,
            ...value(2),
            { text: "'", kind: "string" } as const,
          ]
        : has
          ? [plain(" \\\n  --data-raw "), ...written()]
          : []),
    ];
  }

  if (language === "typescript") {
    const lines = headers.flatMap(([name, parts]) => [
      plain("\n      "),
      /^[A-Za-z]\w*$/.test(name)
        ? plain(name)
        : ({ text: quoted(name, language), kind: "string" } as const),
      plain(": "),
      ...string(parts),
      plain(","),
    ]);
    return [
      word("const"),
      plain(" response = "),
      word("await"),
      plain(" "),
      call("fetch"),
      plain("(\n  "),
      ...string(address),
      plain(",\n  {\n    method: "),
      { text: `"${method}"`, kind: "string" },
      plain(","),
      ...(headers.length > 0
        ? [plain("\n    headers: {"), ...lines, plain("\n    },")]
        : []),
      ...(has
        ? [
            plain("\n    body: "),
            ...(json
              ? [call("JSON.stringify"), plain("("), ...value(4), plain(")")]
              : written()),
            plain(","),
          ]
        : []),
      plain("\n  },\n);\n"),
      word("const"),
      plain(" data = "),
      word("await"),
      plain(" response."),
      call("json"),
      plain("();"),
    ];
  }

  // `json=` brings the usual type along.
  const own = headers.filter(
    ([name]) =>
      !(json && name === "Content-Type" && body.type === "application/json"),
  );
  return [
    word("import"),
    plain(" requests\n\nresponse = requests."),
    call(
      ["OPTIONS", "TRACE"].includes(method) ? "request" : method.toLowerCase(),
    ),
    plain("(\n  "),
    ...(["OPTIONS", "TRACE"].includes(method)
      ? [{ text: `"${method}"`, kind: "string" } as const, plain(",\n  ")]
      : []),
    ...string(address),
    plain(",\n"),
    ...(own.length > 0
      ? [
          plain("  headers={\n"),
          ...own.flatMap(([name, parts]) => [
            plain("    "),
            { text: quoted(name, language), kind: "string" } as const,
            plain(": "),
            ...string(parts),
            plain(",\n"),
          ]),
          plain("  },\n"),
        ]
      : []),
    ...(json
      ? [plain("  json="), ...value(2), plain(",\n")]
      : has
        ? [plain("  data="), ...written(), plain(".encode(),\n")]
        : []),
    plain(")\ndata = response."),
    call("json"),
    plain("()"),
  ];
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
