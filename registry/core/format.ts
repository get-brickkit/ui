/** Any value that survives `JSON.stringify` and `JSON.parse`. */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

/** `850ms`, `4.2s`, `3m 05s`, `2h 14m`. Negative input (clock skew) reads as zero. */
export function formatDuration(ms: number): string {
  const safe = Math.max(0, ms);
  if (safe < 1000) return `${Math.round(safe)}ms`;
  const tenths = Math.floor(safe / 100) / 10;
  if (tenths < 60) return `${tenths.toFixed(1)}s`;
  const seconds = Math.floor(safe / 1000);
  const minutes = Math.floor(seconds / 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  if (minutes < 60) return `${minutes}m ${pad(seconds % 60)}s`;
  return `${Math.floor(minutes / 60)}h ${pad(minutes % 60)}m`;
}

/** Time that is still passing, in whole seconds: `4s`, `3m 05s`. */
export function formatElapsed(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  return seconds < 60 ? `${seconds}s` : formatDuration(seconds * 1000);
}

/** `14:02:31`, in the reader's time zone. Only call it in the browser. */
export function formatClock(at: number): string {
  return new Date(at).toLocaleTimeString("en-GB");
}

/** Whole seconds left, rounded up, so a countdown shows `0:01` until it is over. */
export function formatCountdown(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, "0");
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}:${pad(seconds % 60)}`;
  return `${Math.floor(minutes / 60)}:${pad(minutes % 60)}:${pad(seconds % 60)}`;
}

export function formatPercent(ratio: number | null): string {
  if (ratio === null) return "No results";
  // Never round 199 of 200 up to 100%.
  const percent = ratio * 100;
  return `${percent > 99 && percent < 100 ? Math.floor(percent * 10) / 10 : Math.round(percent)}%`;
}

/** `1,284`. One locale, so the server and the browser agree. */
export const formatCount = (count: number): string =>
  count.toLocaleString("en");

/** `1 case`, `3 cases`. */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${formatCount(count)} ${count === 1 ? one : many}`;
}

/** A message for anything thrown or passed to an error callback. */
export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  if (typeof error === "string" && error) return error;
  return "Something went wrong.";
}

const printed = new WeakMap<object, string>();

/** Text for a JSON value: strings as they are, the rest as indented JSON. */
export function formatJson(value: JsonValue): string {
  if (typeof value === "string") return value;
  if (value === null || typeof value !== "object") return String(value);
  // Views call this on every render, and an output can be megabytes.
  let text = printed.get(value);
  if (text === undefined) {
    text = JSON.stringify(value, null, 2);
    printed.set(value, text);
  }
  return text;
}

// Bidi controls, zero-width characters and other invisible code points. A tool
// argument can use them to make one command look like another.
const HIDDEN =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb]/g;

// The two joiners belong inside an emoji, and inside words of scripts that
// change a letter's shape. Anywhere else they hide something.
const JOINED =
  /(?<=[\p{Extended_Pictographic}\p{Emoji_Modifier}\ufe0f])\u200d(?=\p{Extended_Pictographic})|(?<=[\p{Script=Arabic}\p{Script=Devanagari}\p{Script=Bengali}\p{Mn}])[\u200c\u200d](?=\p{L})/gu;

/** Shows characters that would otherwise be invisible as `\u202e`. */
export function revealHidden(text: string): string {
  if (text.search(HIDDEN) < 0) return text;
  const fine = new Set([...text.matchAll(JOINED)].map((match) => match.index));
  return text.replace(HIDDEN, (char, index: number) =>
    fine.has(index)
      ? char
      : `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
}

export const PREVIEW_CHARS = 10_000;

/**
 * The part of a long text to put in the page. The browser lays out all of a
 * `<pre>` at once, so megabytes of output would freeze it.
 */
export function clipText(
  text: string,
  limit: number,
): { text: string; hidden: number } {
  if (text.length <= limit) return { text, hidden: 0 };
  // Do not cut a surrogate pair in half.
  const code = text.charCodeAt(limit - 1);
  const end = code >= 0xd800 && code <= 0xdbff ? limit - 1 : limit;
  return { text: text.slice(0, end), hidden: text.length - end };
}
