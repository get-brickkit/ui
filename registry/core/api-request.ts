import {
  cleanServer,
  type ApiOperation,
  type ApiParameter,
  type ApiSchema,
} from "./api";
import type { ApiCall } from "./api-draft";
import type { JsonValue } from "./format";

/*
 * What a call looks like on its way: its address, its headers and its body.
 * Your code sends it, and adds the token.
 */

export type BuiltRequest = {
  method: string;
  url: string;
  headers: Record<string, string>;
  body?: string;
};

/** A piece of an address or a header, with the field it comes from. */
export type RequestPart = {
  text: string;
  mark?: string;
  /** Stands for a secret with this name, and `text` is what somebody typed. */
  secret?: string;
};

export const encodePart = (text: string): string =>
  encodeURIComponent(text.replaceAll(/\p{Surrogate}/gu, "\ufffd")).replaceAll(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
/** The document's own part of an address, where only strange characters change. */
const cleanAddress = (text: string): string =>
  text.replaceAll(/[^\w\-.~:/?@&+,;=%]/gu, encodePart);

const plainText = (value: JsonValue): string =>
  typeof value === "string" ? value : JSON.stringify(value);
const isObject = (
  value: JsonValue,
): value is { readonly [key: string]: JsonValue } =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const GLUE = { spaceDelimited: "%20", pipeDelimited: "%7C" } as const;

/** A value as the pairs of a query, the way its parameter asks for. */
function queryPairs(
  { name, style, explode }: Pick<ApiParameter, "name" | "style" | "explode">,
  value: JsonValue,
): Array<[name: string, value: string]> {
  if (style === "json" || typeof value !== "object" || value === null) {
    return [[encodePart(name), encodePart(plainText(value))]];
  }
  const encoded = (each: JsonValue) => encodePart(plainText(each));
  const glue = style in GLUE ? GLUE[style as keyof typeof GLUE] : ",";
  if (!isObject(value)) {
    const items = value as readonly JsonValue[];
    return explode
      ? items.map((each) => [encodePart(name), encoded(each)])
      : [[encodePart(name), items.map(encoded).join(glue)]];
  }
  const entries = Object.entries(value);
  if (style === "deepObject") {
    return entries.map(([key, each]) => [
      encodePart(`${name}[${key}]`),
      encoded(each),
    ]);
  }
  return explode
    ? entries.map(([key, each]) => [encodePart(key), encoded(each)])
    : [
        [
          encodePart(name),
          entries
            .flatMap(([key, each]) => [encodePart(key), encoded(each)])
            .join(glue),
        ],
      ];
}

/** Lists and objects in a path, a header or a cookie, with commas between. */
const inOneLine = (
  value: JsonValue,
  encode: (text: string) => string,
): string =>
  typeof value !== "object" || value === null
    ? encode(plainText(value))
    : (isObject(value) ? Object.entries(value).flat() : [...value])
        .map((each) => encode(plainText(each as JsonValue)))
        .join(",");

const secretOf = ({ name, schema }: { name: string; schema: ApiSchema }) =>
  schema.secret ? { secret: name } : {};

/** The address in pieces. A path field that is not filled in stays `{name}`. */
export function addressParts(
  operation: ApiOperation,
  call: ApiCall,
  server = operation.server,
): RequestPart[] {
  const path = operation.path.replace(/^\/*/, "/");
  const parts: RequestPart[] = [{ text: cleanAddress(cleanServer(server)) }];
  for (const piece of path.split(/(\{[^{}]+\})/)) {
    const name = /^\{(.+)\}$/.exec(piece)?.[1];
    if (name === undefined) {
      if (piece) parts.push({ text: cleanAddress(piece) });
      continue;
    }
    const value = Object.hasOwn(call.path, name) ? call.path[name] : undefined;
    const field = operation.parameters.find(
      (each) => each.in === "path" && each.name === name,
    );
    parts.push({
      mark: name,
      ...(value === undefined
        ? { text: `{${cleanAddress(name)}}` }
        : {
            text: inOneLine(value, encodePart),
            ...(field ? secretOf(field) : {}),
          }),
    });
  }
  let glue = path.includes("?") ? "&" : "?";
  for (const field of operation.parameters) {
    if (field.in !== "query" || !Object.hasOwn(call.query, field.name))
      continue;
    for (const [name, value] of queryPairs(field, call.query[field.name]!)) {
      const { mark, secret } = {
        mark: field.name,
        secret: undefined,
        ...secretOf(field),
      };
      parts.push({ text: glue }, { text: `${name}=`, mark });
      parts.push({ text: value, mark, ...(secret ? { secret } : {}) });
      glue = "&";
    }
  }
  return parts;
}

/** `fetch` refuses a header with a character above U+00FF. */
const inLatin = (text: string) =>
  // eslint-disable-next-line no-control-regex
  text.replaceAll(/[^\u0000-\u00ff]+/gu, encodePart);
const cleanHeader = (text: string) =>
  // eslint-disable-next-line no-control-regex
  inLatin(text.replaceAll(/[\u0000-\u001f\u007f]+/g, " ").trim());
const cleanCookie = (text: string) =>
  // eslint-disable-next-line no-control-regex
  inLatin(text.replaceAll(/[\u0000-\u0020\u007f",;\\]/g, encodePart));

/** Each header with its value in pieces, and without the token. */
export function headerParts(
  operation: ApiOperation,
  call: ApiCall,
): Array<[name: string, parts: RequestPart[]]> {
  const headers: Array<[string, RequestPart[]]> = [];
  const cookies: RequestPart[] = [];
  if (call.body !== undefined && operation.body) {
    headers.push(["Content-Type", [{ text: operation.body.type }]]);
  }
  for (const field of operation.parameters) {
    const { name, in: place } = field;
    if (place !== "header" && place !== "cookie") continue;
    if (!Object.hasOwn(call[place], name)) continue;
    const value = call[place][name]!;
    const rest = { mark: name, ...secretOf(field) };
    if (place === "header") {
      headers.push([
        name,
        [{ text: cleanHeader(inOneLine(value, (text) => text)), ...rest }],
      ]);
    } else {
      cookies.push(
        { text: `${cookies.length > 0 ? "; " : ""}${cleanCookie(name)}=` },
        { text: inOneLine(value, cleanCookie), ...rest },
      );
    }
  }
  if (cookies.length > 0) headers.push(["Cookie", cookies]);
  return headers;
}

/** The body of a web form, `a=1&b=2`, in pieces. */
export function formParts(
  body: JsonValue,
  schema: ApiSchema | undefined,
): RequestPart[] {
  if (!isObject(body)) return [{ text: encodePart(plainText(body)) }];
  const parts: RequestPart[] = [];
  for (const [name, value] of Object.entries(body)) {
    const field = schema?.fields?.find((each) => each.name === name);
    for (const [key, text] of queryPairs(
      { name, style: isObject(value) ? "json" : "form", explode: true },
      value,
    )) {
      if (parts.length > 0) parts.push({ text: "&" });
      parts.push(
        { text: `${key}=`, mark: name },
        { text, mark: name, ...(field ? secretOf(field) : {}) },
      );
    }
  }
  return parts;
}

const join = (parts: RequestPart[]) => parts.map(({ text }) => text).join("");

/** The body as the text that is sent. */
function bodyText(operation: ApiOperation, body: JsonValue): string {
  if (operation.body?.format === "form") {
    return join(formParts(body, operation.body.schema));
  }
  return operation.body?.format === "text"
    ? plainText(body)
    : JSON.stringify(body);
}

/**
 * The request to send, for `fetch` or anything like it. It has no token, so
 * add yours. `server` takes the place of the address in the document.
 */
export function buildRequest(
  operation: ApiOperation,
  call: ApiCall,
  server?: string,
): BuiltRequest {
  return {
    method: operation.method,
    url: join(addressParts(operation, call, server)),
    headers: Object.fromEntries(
      headerParts(operation, call).map(([name, parts]) => [name, join(parts)]),
    ),
    ...(call.body === undefined
      ? {}
      : { body: bodyText(operation, call.body) }),
  };
}
