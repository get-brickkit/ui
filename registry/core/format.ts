/** Any value that survives `JSON.stringify` and `JSON.parse`. */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | readonly JsonValue[]
  | { readonly [key: string]: JsonValue };

/** `850ms`, `4.2s`, `3m 05s`, `2h 14m`. Negative input (clock skew) reads as zero. */
export function formatDuration(ms: number): string {
  const safe = Math.max(0, Math.round(ms));
  if (safe < 1000) return `${safe}ms`;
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

const formatDay = (at: number) =>
  new Date(at).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/** `23 Dec, 14:02:31`. Only call it in the browser. */
export const formatDate = (at: number): string =>
  `${formatDay(at)}, ${formatClock(at)}`;

/**
 * A moment on a time axis: `14:02:31`, `14:02` or `23 Dec, 14:00`, by how long
 * the axis is. Only call it in the browser.
 */
export function formatMoment(at: number, axisMs: number): string {
  const clock = formatClock(at);
  if (axisMs <= 3_600_000) return clock;
  if (axisMs <= 86_400_000) return clock.slice(0, 5);
  return `${formatDay(at)}, ${clock.slice(0, 5)}`;
}

/** Whole seconds left, rounded up, so a countdown shows `0:01` until it is over. */
export function formatCountdown(ms: number): string {
  const seconds = Math.max(0, Math.ceil(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, "0");
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}:${pad(seconds % 60)}`;
  return `${Math.floor(minutes / 60)}:${pad(minutes % 60)}:${pad(seconds % 60)}`;
}

/** For one request: `28ms`, `1.10s`, then the same as `formatDuration`. */
export function formatLatency(ms: number): string {
  if (ms > 0 && ms < 1) return "<1ms";
  return ms >= 999.5 && ms < 9_995
    ? `${(ms / 1000).toFixed(2)}s`
    : formatDuration(ms);
}

/** `13.0%`, with the tenth that a small error rate needs. */
export function formatRate(ratio: number): string {
  if (ratio > 0 && ratio < 0.001) return "<0.1%";
  // Never round 1,999 of 2,000 up to 100%.
  const percent = ratio * 100;
  return `${(percent < 100 ? Math.min(percent, 99.9) : 100).toFixed(1)}%`;
}

export function formatPercent(ratio: number | null): string {
  if (ratio === null) return "No results";
  if (ratio > 0 && ratio < 0.001) return "<0.1%";
  const percent = ratio * 100;
  // Never round 199 of 200 up to 100%, or 1 of 300 down to 0%.
  if (percent > 99 && percent < 100) return `${Math.floor(percent * 10) / 10}%`;
  return `${percent < 1 ? Math.round(percent * 10) / 10 : Math.round(percent)}%`;
}

/** `1,284`. One locale, so the server and the browser agree. */
export const formatCount = (count: number): string =>
  count.toLocaleString("en");

/** `1 case`, `3 cases`. */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${formatCount(count)} ${count === 1 ? one : many}`;
}

/**
 * A key for each id, to draw a list by. An id that comes again gets a number,
 * because a list with one key twice loses rows, or stops.
 */
export function keysOf(ids: readonly string[]): string[] {
  const known = new Set(ids);
  const counts = new Map<string, number>();
  return ids.map((id) => {
    let count = (counts.get(id) ?? 0) + 1;
    let key = id;
    // Another item can have the id that a number would make.
    if (count > 1) while (known.has((key = `${id} ${count}`))) count++;
    known.add(key);
    counts.set(id, count);
    return key;
  });
}

/**
 * One item for each id, as it was the last time. A stream that connects again
 * sends some of them twice.
 */
export function uniqueById<Item extends { readonly id: string }>(
  items: readonly Item[],
): readonly Item[] {
  const byId = new Map(items.map((each) => [each.id, each]));
  return byId.size === items.length ? items : [...byId.values()];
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

// Everything that Unicode says to draw as nothing: zero-width characters, fillers,
// variation selectors, tag characters. Then control characters, line separators
// and the empty braille pattern, which look like nothing or a space. A tool argument can use them to make one command
// look like another, or to carry a whole hidden sentence.
const HIDDEN =
  // eslint-disable-next-line no-control-regex
  /[\p{Default_Ignorable_Code_Point}\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u2028\u2029\u2800\ufff9-\ufffb]/gu;

// Where some of them belong: inside an emoji, a keycap or one of the three
// flags that are written with tags, and inside words of scripts that change a
// letter's shape. Anywhere else they hide something.
const BELONGS = new RegExp(
  [
    String.raw`(?<=[\p{Extended_Pictographic}\p{Emoji_Modifier}\ufe0f])\u200d(?=\p{Extended_Pictographic})`,
    String.raw`(?<=\p{Extended_Pictographic})[\ufe0e\ufe0f]`,
    String.raw`(?<=[\d#*])\ufe0f(?=\u20e3)`,
    String.raw`(?<=\u{1f3f4})\u{e0067}\u{e0062}(?:\u{e0065}\u{e006e}\u{e0067}|\u{e0073}\u{e0063}\u{e0074}|\u{e0077}\u{e006c}\u{e0073})\u{e007f}`,
    String.raw`(?<=\p{Script=Han})[\ufe00-\ufe02\u{e0100}-\u{e01ef}]`,
    String.raw`(?<=[\p{Script=Arabic}\p{Script=Devanagari}\p{Script=Bengali}\p{Mn}])[\u200c\u200d](?=\p{L})`,
  ].join("|"),
  "gu",
);

/** Shows characters that would otherwise be invisible as `\u202e`. */
export function revealHidden(text: string): string {
  if (text.search(HIDDEN) < 0) return text;
  const fine = [...text.matchAll(BELONGS)].map(
    (match) => [match.index, match.index + match[0].length] as const,
  );
  let next = 0;
  return text.replace(HIDDEN, (char, index: number) => {
    while (next < fine.length && fine[next]![1] <= index) next++;
    if (next < fine.length && fine[next]![0] <= index) return char;
    const code = char.codePointAt(0)!.toString(16);
    return code.length > 4 ? `\\u{${code}}` : `\\u${code.padStart(4, "0")}`;
  });
}

const inPairs = (code: number): string =>
  String.fromCodePoint(code).replaceAll(
    /[^]/g,
    (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );

/**
 * A text between double quotes, which JSON, TypeScript and Python read alike.
 * `hidden` writes a character that nobody can see, by its number.
 */
export function quoteJson(text: string, hidden = inPairs): string {
  if (revealHidden(text) === text) return JSON.stringify(text);
  const inner = [...text].map((char) =>
    revealHidden(char) === char
      ? JSON.stringify(char).slice(1, -1)
      : hidden(char.codePointAt(0)!),
  );
  return `"${inner.join("")}"`;
}

export type TextPiece = { text: string; found: boolean };

/** A text in pieces, with every place of these words apart. The words are in lower case. */
export function markWords(text: string, words: readonly string[]): TextPiece[] {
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
