import type { ApiSchema } from "./api";
import type { RequestPart } from "./api-request";
import type { CodeKind } from "./api-styles";
import { revealHidden, type JsonValue } from "./format";

/*
 * What the languages of `api-samples.ts` have in common. Code is made of small
 * pieces with a meaning, so a view gives them colours and nothing is ever HTML.
 * A secret never gets into it.
 */

export type CodeToken = {
  text: string;
  kind?: CodeKind;
  /** The field it comes from. */
  mark?: string;
};

/** A call as every language writes it. */
export type SampleCall = {
  method: string;
  address: RequestPart[];
  headers: Array<[name: string, parts: RequestPart[]]>;
  body:
    | { kind: "json"; type: string; value: JsonValue; schema: ApiSchema }
    | { kind: "text"; type: string; parts: RequestPart[] }
    | null;
};

export const word = (text: string): CodeToken => ({ text, kind: "keyword" });
export const call = (text: string): CodeToken => ({ text, kind: "name" });
export const plain = (text: string): CodeToken => ({ text });
export const string = (text: string): CodeToken => ({ text, kind: "string" });

/** The headers without the type of a JSON body, for a client that adds it. */
export const withoutJsonType = ({ headers, body }: SampleCall) =>
  headers.filter(
    ([name]) =>
      name !== "Content-Type" ||
      body?.kind !== "json" ||
      body.type !== "application/json",
  );

/** `POST` as `Post`. */
export const capital = (method: string) =>
  method.charAt(0) + method.slice(1).toLowerCase();

/** `client secret` as a variable: `CLIENT_SECRET`, `clientSecret` or `client_secret`. */
export function secretName(
  words: string,
  style: "upper" | "camel" | "snake",
): string {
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
  if (style === "upper") return parts.join("_").toUpperCase();
  if (style === "snake") return parts.join("_");
  return parts
    .map((part, index) =>
      index === 0 ? part : part.charAt(0).toUpperCase() + part.slice(1),
    )
    .join("");
}

const ESCAPES: Record<string, string> = {
  "\\": "\\\\",
  '"': '\\"',
  "\n": "\\n",
  "\r": "\\r",
  "\t": "\\t",
};
/**
 * Makes the function that writes a text for the inside of "...". `hidden`
 * writes a character that nobody can see, by its number. Half of a character
 * pair becomes U+FFFD, because not every language can hold one.
 */
export const escaper =
  (hidden: (code: number) => string, more: Record<string, string> = {}) =>
  (text: string): string => {
    const all = { ...ESCAPES, ...more };
    const allSeen = revealHidden(text) === text;
    return [...text.replaceAll(/\p{Surrogate}/gu, "\ufffd")]
      .map((char) =>
        Object.hasOwn(all, char)
          ? all[char]!
          : allSeen || revealHidden(char) === char
            ? char
            : hidden(char.codePointAt(0)!),
      )
      .join("");
  };
/** `\u{202e}` */
export const inBraces = (code: number) => `\\u{${code.toString(16)}}`;
/** `\u202e`, and `\U000e0061` for one that does not fit. */
export const inFours = (code: number) =>
  code > 0xffff
    ? `\\U${code.toString(16).padStart(8, "0")}`
    : `\\u${code.toString(16).padStart(4, "0")}`;

/** Whether a name stands in this text for something secret. */
export const hasSecret = (parts: readonly RequestPart[]) =>
  parts.some(({ secret }) => secret !== undefined);

const markOf = (mark: string | undefined) => (mark ? { mark } : {});
const filled = (parts: readonly RequestPart[]) =>
  parts.filter(({ text, secret }) => text !== "" || secret !== undefined);

/** A text with the names inside of its quotes, such as `"Bearer #{token}"`. */
export function quotedText(
  parts: readonly RequestPart[],
  style: {
    open?: string;
    close?: string;
    inside: (text: string) => string;
    /** A name, given its words and the text that comes after it. */
    name: (secret: string, after: string) => string;
  },
): CodeToken[] {
  const { open = '"', close = '"', inside, name } = style;
  return [
    string(open),
    ...filled(parts).map(({ text, secret, mark }, index, all): CodeToken => ({
      ...string(
        secret === undefined
          ? inside(text)
          : name(secret, all[index + 1]?.text ?? ""),
      ),
      ...markOf(mark),
    })),
    string(close),
  ];
}

/** A text with the names beside it, such as `"Bearer " + token`. */
export function joinedText(
  parts: readonly RequestPart[],
  inside: (text: string) => string,
): CodeToken[] {
  const tokens: CodeToken[] = [];
  let isOpen = false;
  const close = () => {
    if (isOpen) tokens.push(string('"'));
    isOpen = false;
  };
  for (const { text, secret, mark } of filled(parts)) {
    if (secret !== undefined) close();
    if (!isOpen && tokens.length > 0) tokens.push(plain(" + "));
    if (secret !== undefined) {
      tokens.push({ text: secretName(secret, "camel"), ...markOf(mark) });
      continue;
    }
    if (!isOpen) tokens.push(string('"'));
    isOpen = true;
    tokens.push({ ...string(inside(text)), ...markOf(mark) });
  }
  close();
  return tokens.length > 0 ? tokens : [string('""')];
}

/** How a language writes a JSON value. What is left out is as in JSON. */
export type Literals = {
  /** One level, two spaces if it is left out. */
  indent?: string;
  /** Goes to the next line. */
  line?: (indent: string) => string;
  object?: (names: string[]) => readonly [open: string, close: string];
  list?: readonly [open: string, close: string];
  emptyObject?: string;
  emptyList?: string;
  key?: (name: string) => string;
  colon?: string;
  /** The last item has a comma as well. */
  endsWithComma?: boolean;
  text: (text: string) => string;
  secret: (words: string) => CodeToken;
  true?: string;
  false?: string;
  null?: string;
  number?: (value: number) => string;
};

const fieldOf = (
  schema: ApiSchema | undefined,
  name: string,
): ApiSchema | undefined =>
  schema?.fields?.find((field) => field.name === name)?.schema ??
  schema?.alternatives
    ?.map((each) => fieldOf(each, name))
    .find((each) => each !== undefined) ??
  schema?.others;

/** A value in the code of a language, where each field knows its own place. */
export function valueTokens(
  value: JsonValue,
  schema: ApiSchema | undefined,
  literals: Literals,
  indent = "",
  mark = "",
): CodeToken[] {
  const {
    indent: step = "  ",
    line = (inner) => `\n${inner}`,
    object = () => ["{", "}"],
    list = ["[", "]"],
    emptyObject = "{}",
    emptyList = "[]",
    text,
    key = text,
    colon = ": ",
    endsWithComma = false,
    secret,
    number = String,
  } = literals;
  const own = markOf(mark);
  if (typeof value === "string") {
    return schema?.secret
      ? [{ ...secret(mark.split(".").at(-1) ?? ""), ...own }]
      : [{ ...string(text(value)), ...own }];
  }
  if (typeof value !== "object" || value === null) {
    const written =
      typeof value === "number"
        ? number(value)
        : (literals[`${value}`] ?? `${value}`);
    return [{ text: written, kind: "number", ...own }];
  }
  const isList = Array.isArray(value);
  const entries = Object.entries(value);
  if (entries.length === 0) {
    return [{ text: isList ? emptyList : emptyObject, ...own }];
  }
  const inner = indent + step;
  const [open, close] = isList ? list : object(Object.keys(value));
  return [
    plain(open),
    ...entries.flatMap(([name, each], index): CodeToken[] => {
      const before = plain(`${index > 0 ? "," : ""}${line(inner)}`);
      if (isList) {
        return [
          before,
          ...valueTokens(each, schema?.items, literals, inner, mark),
        ];
      }
      const at = mark ? `${mark}.${name}` : name;
      const isLeaf = typeof each !== "object" || each === null;
      return [
        before,
        { text: key(name), kind: "name", mark: at },
        { text: colon, ...(isLeaf ? { mark: at } : {}) },
        ...valueTokens(each, fieldOf(schema, name), literals, inner, at),
      ];
    }),
    plain(`${endsWithComma ? "," : ""}${line(indent)}${close}`),
  ];
}

/** Whole numbers that do not fit a language's own are written as `1.2e+19`. */
export const typedNumber = (value: number): string =>
  Number.isInteger(value) && !Number.isSafeInteger(value)
    ? value.toExponential()
    : String(value);
