import {
  clipText,
  formatCount,
  formatDuration,
  formatLatency,
  plural,
  revealHidden,
  uniqueById,
  type JsonValue,
} from "./format";
import { roundTop } from "./series";
import {
  readWindow,
  type ChosenWindow,
  type TimeBucket,
  type TimeWindow,
} from "./window";

/** What needs somebody comes first. A bar has them in this order, from its top. */
export const LEVELS = ["error", "warn", "info", "debug"] as const;
export type LogLevel = (typeof LEVELS)[number];
export const LEVEL_LABEL: Record<LogLevel, string> = {
  error: "Error",
  warn: "Warning",
  info: "Info",
  debug: "Debug",
};

export type LogLine = {
  id: string;
  /** Epoch milliseconds. */
  at: number;
  level: LogLevel;
  message: string;
  service?: string;
  /** What else the line says: `{ order: "ord_58211", status: 500 }`. */
  fields?: { readonly [name: string]: JsonValue };
};

// Text. A line can come from anywhere, so nothing in it may act.

/*
 * What a terminal takes as a command: colours, links, titles, a moved cursor.
 * They are left out. One that has no end loses only its start, so the words
 * after it stay in view.
 */
const TERMINAL =
  // eslint-disable-next-line no-control-regex
  /\u001b(?:\[[0-?]*[ -/]*[@-~]|[\]PX^_][^\u0007\u001b]*(?:\u0007|\u001b\\)|[ -/]*[0-~])|\u009b[0-?]*[ -/]*[@-~]/g;

/** The text without the commands of a terminal, and with what is invisible written out. */
export const plainText = (text: string): string =>
  revealHidden(text.replace(TERMINAL, ""));

const valueText = (value: JsonValue): string =>
  plainText(typeof value === "string" ? value : JSON.stringify(value));

export type ShownField = { readonly name: string; readonly text: string };
export type ShownLine = {
  readonly message: string;
  readonly service: string;
  readonly fields: readonly ShownField[];
  /** All of it in lower case, to search in. */
  readonly search: string;
};
const shown = new WeakMap<LogLine, ShownLine>();

/** The texts of a line as they are drawn. Search looks in the same ones. */
export function shownLine(line: LogLine): ShownLine {
  const known = shown.get(line);
  if (known) return known;
  const message = plainText(line.message);
  const service = plainText(line.service ?? "");
  const fields = Object.entries(line.fields ?? {}).map(([name, value]) => ({
    name: plainText(name),
    text: valueText(value),
  }));
  const pairs = [
    { name: "level", text: line.level },
    ...(service ? [{ name: "service", text: service }] : []),
    ...fields,
  ];
  const made = {
    message,
    service,
    fields,
    search: [message, ...pairs.map(({ name, text }) => `${name}:${text}`)]
      .join("\n")
      .toLowerCase(),
  };
  shown.set(line, made);
  return made;
}

// Search

/** A word, a phrase or a field and how its value starts, in lower case. */
export type SearchTerm = {
  readonly key: string | null;
  readonly value: string;
  /** As it was typed. */
  readonly raw: string;
};

/**
 * Reads `payments "too long" level:error order:"ord 5"`: words, phrases in
 * quotes, and fields with a value. A line has to match all of them.
 */
export function readSearch(text: string): SearchTerm[] {
  return [
    ...text
      .toLowerCase()
      // A quote without an end takes the rest, while somebody still types it.
      .matchAll(/(?:([^\s":]+):)?(?:"([^"]*)"?|(\S+))/g),
  ].flatMap(([raw, key = null, quoted, bare]) => {
    const value = quoted ?? bare ?? "";
    return key === null && value === "" ? [] : [{ key, value, raw }];
  });
}

function matches(line: LogLine, { key, value, raw }: SearchTerm): boolean {
  const { service, fields, search } = shownLine(line);
  if (key === null) return search.includes(value);
  if (key === "level") {
    return [line.level, LEVEL_LABEL[line.level].toLowerCase()].some((each) =>
      each.startsWith(value),
    );
  }
  if (key === "service") return service.toLowerCase().startsWith(value);
  return (
    fields.some(
      (field) =>
        field.name.toLowerCase() === key &&
        field.text.toLowerCase().startsWith(value),
    ) ||
    // Not every colon is about a field: `10:32`, `https://example.com`.
    search.includes(raw)
  );
}

/** The lines that match a search, each once, as it was the last time. */
export function findLines(
  lines: readonly LogLine[],
  search: string,
  /** Only the lines of this service. */
  service: string | null = null,
): readonly LogLine[] {
  const terms = readSearch(search);
  const all = uniqueById(lines);
  if (terms.length === 0 && service === null) return all;
  return all.filter(
    (line) =>
      (service === null || line.service === service) &&
      terms.every((term) => matches(line, term)),
  );
}

/** What to mark in a text. A field is found by its value, and its line says so already. */
export const wordsIn = (search: string): string[] =>
  readSearch(search).flatMap(({ key, value }) => (key === null ? [value] : []));

/** Long enough to tell values apart, and short enough for an input. */
const LONGEST_VALUE = 120;
/** The search for a value of a field, as somebody would type it. */
export function searchFor(name: string, text: string): string {
  // A quote or a new line cannot be typed inside of quotes. The start is enough.
  const start = clipText(text.split(/["\n\r]/, 1)[0]!, LONGEST_VALUE).text;
  const value = start === "" || /\s/.test(start) ? `"${start}"` : start;
  return /[\s":]/.test(name) || name === "" ? value : `${name}:${value}`;
}

/** The field that says which request a line belongs to. */
export const traceOf = (line: LogLine): ShownField | null =>
  shownLine(line).fields.find(
    ({ name, text }) => text !== "" && /^trace(_?id)?$/i.test(name),
  ) ?? null;
/** `/traces/{trace}` with the id of a trace, whatever is in it. */
export const traceUrlOf = (template: string, trace: string): string =>
  template.replaceAll("{trace}", () =>
    // Half of a character pair cannot be encoded.
    encodeURIComponent(trace.replace(/\p{Surrogate}/gu, "\ufffd")),
  );

// Which lines, and in what order

/** Newest first. Of two at the same moment, the one that came last. */
export const newestFirst = (lines: readonly LogLine[]): LogLine[] =>
  [...uniqueById(lines)].reverse().sort((a, b) => b.at - a.at);

/** The lines to list: those in the window, of the levels that are on. */
export const showLines = (
  lines: readonly LogLine[],
  window: TimeWindow | null,
  hidden: readonly LogLevel[] = [],
): LogLine[] =>
  newestFirst(lines).filter(
    ({ at, level }) =>
      !hidden.includes(level) &&
      (window === null || (at >= window.from && at < window.to)),
  );

/** One row of the stream: a line, or the same line again and again. */
export type LogRow = {
  /** The newest of them. */
  readonly line: LogLine;
  readonly times: number;
  /** When it was logged first, of the ones in this row. */
  readonly firstAt: number;
  /** Stays while the line repeats, so the row stays too. */
  readonly key: string;
};

/**
 * Warnings and errors that repeat become one row. An info line never does,
 * because it is there for its fields. A line that is open starts its own row.
 * The lines are the newest first.
 */
export function foldLines(
  lines: readonly LogLine[],
  openId: string | null = null,
): LogRow[] {
  const rows: LogRow[] = [];
  for (const line of lines) {
    const last = rows.at(-1);
    const repeats =
      last !== undefined &&
      line.id !== openId &&
      (line.level === "warn" || line.level === "error") &&
      line.level === last.line.level &&
      line.message === last.line.message &&
      line.service === last.line.service;
    const row = { firstAt: line.at, key: line.id };
    if (repeats) {
      rows[rows.length - 1] = { ...last, times: last.times + 1, ...row };
    } else rows.push({ line, times: 1, ...row });
  }
  return rows;
}

export type NearLine = { readonly line: LogLine; readonly offset: string };
/** What was logged just before and after a line, newest first, with the line itself. */
export function linesAround(
  lines: readonly LogLine[],
  line: LogLine,
  each = 2,
): NearLine[] {
  const all = newestFirst(lines);
  const at = all.findIndex(({ id }) => id === line.id);
  if (at < 0) return [];
  return all.slice(Math.max(0, at - each), at + each + 1).map((near) => ({
    line: near,
    offset:
      near.id === line.id
        ? "here"
        : `${near.at < line.at || (near.at === line.at && all.indexOf(near) > at) ? "−" : "+"}${formatDuration(Math.abs(near.at - line.at))}`,
  }));
}

// What a row and an open line say

/** Longer than any row is wide. */
const ROW_CHARS = 400;
export const rowText = (text: string): string => clipText(text, ROW_CHARS).text;

/** An id of a trace is for a machine, and the error is in the message already. */
const NOT_IN_ROW = /^(trace|span)(_?id)?$|^(error|stack)$/i;
const IS_DURATION = /^(ms|duration_?ms)$/i;
const IN_ROW = 3;

/** The first fields for the row: `order=ord_58211`, `240ms`. */
export function summaryOf(line: LogLine): string[] {
  return shownLine(line)
    .fields.filter(({ name }) => !NOT_IN_ROW.test(name))
    .slice(0, IN_ROW)
    .map(({ name, text }) => {
      const ms = IS_DURATION.test(name) ? Number(text) : NaN;
      return Number.isFinite(ms)
        ? formatLatency(ms)
        : rowText(`${name}=${text}`);
    });
}

const HEADING_CHARS = 200;
/** The message as a heading, and all of it when that is more. */
export function headingOf(line: LogLine): {
  heading: string;
  rest: string | null;
} {
  const { message } = shownLine(line);
  const [first = ""] = message.trimStart().split("\n", 1);
  const { text, hidden } = clipText(first.trimEnd(), HEADING_CHARS);
  return {
    heading:
      text === "" ? "No message" : text[0]!.toUpperCase() + text.slice(1),
    rest:
      hidden > 0 || message.trim().length > first.trim().length
        ? message
        : null,
  };
}

const VALUE_CHARS = 2000;
/** A value to show. A long one is cut, and says so. */
export function fieldText(text: string): string {
  const { text: start, hidden } = clipText(text, VALUE_CHARS);
  return hidden > 0
    ? `${start}… and ${formatCount(hidden)} more characters`
    : start;
}

// Counts

export type LogBucket = TimeBucket & { readonly [Level in LogLevel]: number };

/** Counts lines by level and time. `gaps` are the times that nobody recorded. */
export function bucketLines(
  lines: readonly LogLine[],
  range: TimeWindow,
  bucketMs: number,
  gaps: readonly TimeWindow[] = [],
): LogBucket[] {
  const count = Math.max(1, Math.ceil((range.to - range.from) / bucketMs));
  const buckets = Array.from({ length: count }, (_, index) => {
    const at = range.from + index * bucketMs;
    return {
      at,
      error: 0,
      warn: 0,
      info: 0,
      debug: 0,
      missing: gaps.some((gap) => gap.from < at + bucketMs && gap.to > at),
    };
  });
  for (const { at, level } of uniqueById(lines)) {
    if (at < range.from || at >= range.to) continue;
    buckets[Math.floor((at - range.from) / bucketMs)]![level]++;
  }
  return buckets;
}

/** What the chart says about its buckets, the window and the levels that are on. */
export function readVolume(
  buckets: readonly LogBucket[],
  bucketMs: number,
  window: ChosenWindow | null,
  hidden: readonly LogLevel[],
) {
  const view = readWindow(buckets, bucketMs, window);
  const inside = buckets.slice(view.start, view.end);
  const levels = LEVELS.filter((level) => !hidden.includes(level));
  const totalOf = (bucket: LogBucket) =>
    levels.reduce((sum, level) => sum + bucket[level], 0);
  const most = buckets.reduce((max, each) => Math.max(max, totalOf(each)), 0);
  return {
    ...view,
    levels,
    top: roundTop(most),
    /** How many lines each level has in the window, also when it is off. */
    counts: LEVELS.map((level) => ({
      level,
      on: !hidden.includes(level),
      count: view.outside
        ? "–"
        : formatCount(inside.reduce((sum, each) => sum + each[level], 0)),
    })),
    empty: most === 0 && buckets.every((each) => !each.missing),
    /** `12 lines, 3 errors`, of the levels that are on. */
    textOf: (bucket: LogBucket): string => {
      const total = totalOf(bucket);
      if (bucket.missing && total === 0) return "No data";
      return [
        plural(total, "line"),
        hidden.includes("error") ? null : plural(bucket.error, "error"),
        bucket.missing ? "some missing" : null,
      ]
        .filter(Boolean)
        .join(", ");
    },
  };
}

export const toggleLevel = (
  hidden: readonly LogLevel[],
  level: LogLevel,
): LogLevel[] =>
  hidden.includes(level)
    ? hidden.filter((each) => each !== level)
    : [...hidden, level];
