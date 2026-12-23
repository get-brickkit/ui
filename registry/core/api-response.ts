import { clipText, formatCount, type JsonValue } from "./format";
import type { Tone } from "./tone";

/** What came back, as plain data. */
export type ApiResponse = {
  status: number;
  /** In the order they came. A name can be there more than once. */
  headers?: ReadonlyArray<readonly [name: string, value: string]>;
  /** The body as it came. */
  body: string;
  /** Its size on the way, in bytes. Left out, it is that of the text. */
  size?: number;
  durationMs: number;
  /** Where the time went, in milliseconds. */
  timing?: {
    readonly connect: number;
    readonly wait: number;
    readonly receive: number;
  };
};

const STATUS: Record<number, string> = {
  200: "OK",
  201: "Created",
  202: "Accepted",
  204: "No content",
  206: "Partial content",
  301: "Moved",
  302: "Found",
  303: "See other",
  304: "Not modified",
  307: "Temporary redirect",
  308: "Permanent redirect",
  400: "Bad request",
  401: "Not signed in",
  403: "Not allowed",
  404: "Not found",
  405: "Method not allowed",
  409: "Conflict",
  410: "Gone",
  413: "Too large",
  415: "Wrong content type",
  422: "Not valid",
  429: "Too many requests",
  500: "Server error",
  502: "Bad gateway",
  503: "Unavailable",
  504: "Gateway timeout",
};
const KINDS: Record<string, string> = {
  1: "Informational",
  2: "Succeeded",
  3: "Redirect",
  4: "Client error",
  5: "Server error",
};
export const statusWords = (status: number): string =>
  STATUS[status] ?? KINDS[Math.floor(status / 100)] ?? "Unknown status";
export const statusTone = (status: number): Tone =>
  status >= 500 || status < 100
    ? "bad"
    : status >= 400
      ? "waiting"
      : status >= 300
        ? "running"
        : "good";

/** `193 B`, `12.4 kB` or `3.1 MB`. */
export function formatBytes(bytes: number): string {
  if (bytes < 1000) return `${formatCount(bytes)} B`;
  const [amount, unit] =
    bytes < 999_950 ? [bytes / 1e3, "kB"] : [bytes / 1e6, "MB"];
  return `${amount.toFixed(1)} ${unit}`;
}
export const responseSize = ({ size, body }: ApiResponse): number =>
  size ?? new TextEncoder().encode(body).length;

export const TIMING = [
  ["connect", "Connect"],
  ["wait", "Waiting"],
  ["receive", "Receive"],
] as const;

// The body

/** A number that JavaScript would change, as it was written. */
class ExactNumber {
  readonly source: string;
  constructor(source: string) {
    this.source = source;
  }
}
type BodyValue = JsonValue | ExactNumber;

export type ResponseBody =
  | { kind: "empty" }
  | { kind: "json"; value: BodyValue }
  | { kind: "text"; text: string };

/** Keeps `9007199254740993` from turning into another number. */
const keepExact = (
  _key: string,
  value: JsonValue,
  context?: { source?: string },
): BodyValue =>
  typeof value === "number" &&
  context?.source !== undefined &&
  Math.abs(value) >= Number.MAX_SAFE_INTEGER &&
  String(value) !== context.source
    ? new ExactNumber(context.source)
    : value;

export function readBody({ body, headers = [] }: ApiResponse): ResponseBody {
  if (body === "") return { kind: "empty" };
  const [, type = ""] =
    headers.find(([name]) => name.toLowerCase() === "content-type") ?? [];
  if (/[/+]json/i.test(type) || /^\s*[[{]/.test(body)) {
    try {
      const value = JSON.parse(
        body,
        // Asking for the source of each value takes longer.
        /\d{16}|\de\+?\d\d/i.test(body) ? keepExact : undefined,
      ) as BodyValue;
      return { kind: "json", value };
    } catch {
      // It is shown as the text it is.
    }
  }
  return { kind: "text", text: body };
}

export type BodyRow = {
  key: string;
  depth: number;
  /** The name in an object, the number in a list, or null for the whole. */
  name: string | null;
  inList: boolean;
  /** The place without the numbers of the items, which other views mark. */
  mark: string | null;
  /** Null for a value that has nothing in it to fold. */
  open: boolean | null;
  kind: "string" | "number" | "holds";
  text: string;
  /** How many characters of a long text are not shown. */
  hidden: number;
};

/** Rows of a body before "Show more". */
export const ROWS_AT_ONCE = 300;
const LONGEST = 2000;

/** What is on screen of a body: the open parts, up to `limit` rows. */
export function bodyRows(
  value: BodyValue,
  folded: readonly string[],
  limit: number,
): { rows: BodyRow[]; more: boolean } {
  const closed = new Set(folded);
  const rows: BodyRow[] = [];
  type Next = Pick<BodyRow, "key" | "depth" | "name" | "inList" | "mark"> & {
    value: BodyValue;
  };
  // A body can be nested deeper than functions can call each other.
  const next: Next[] = [
    { value, key: "", depth: 0, name: null, inList: false, mark: null },
  ];
  while (next.length > 0) {
    if (rows.length === limit) return { rows, more: true };
    const { value: each, ...place } = next.pop()!;
    if (each instanceof ExactNumber) {
      rows.push({
        ...place,
        open: null,
        kind: "number",
        text: each.source,
        hidden: 0,
      });
      continue;
    }
    if (typeof each !== "object" || each === null) {
      const isText = typeof each === "string";
      const { text, hidden } = clipText(String(each), LONGEST);
      rows.push({
        ...place,
        open: null,
        kind: isText ? "string" : "number",
        text: isText ? JSON.stringify(text) : text,
        hidden,
      });
      continue;
    }
    const inList = Array.isArray(each);
    const names = inList ? null : Object.keys(each);
    const count = names ? names.length : (each as readonly unknown[]).length;
    const open = count === 0 ? null : !closed.has(place.key);
    rows.push({
      ...place,
      open,
      kind: "holds",
      text:
        count === 0
          ? inList
            ? "[ ]"
            : "{ }"
          : inList
            ? `[ ${count} ]`
            : `{ ${count} }`,
      hidden: 0,
    });
    if (!open) continue;
    // Not more than can be shown, from the last to the first.
    for (let index = Math.min(count, limit) - 1; index >= 0; index--) {
      const name = names ? names[index]! : String(index);
      next.push({
        value: (each as Record<string, BodyValue>)[name]!,
        key: `${place.key}/${name.replaceAll("~", "~0").replaceAll("/", "~1")}`,
        depth: place.depth + 1,
        name,
        inList,
        mark: inList
          ? place.mark
          : place.mark === null
            ? name
            : `${place.mark}.${name}`,
      });
    }
  }
  return { rows, more: false };
}
