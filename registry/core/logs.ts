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

// What a terminal takes as a command. One without an end loses only its start, so it hides no words.
const TERMINAL =
  // eslint-disable-next-line no-control-regex
  /\u001b(?:\[[0-?]*[ -/]*[@-~]|[\]PX^_][^\u0007\u001b]*(?:\u0007|\u001b\\)|[ -/]*[0-~])|\u009b[0-?]*[ -/]*[@-~]/g;

export const plainText = (text: string): string =>
  revealHidden(text.replace(TERMINAL, ""));

const valueText = (value: JsonValue): string =>
  plainText(typeof value === "string" ? value : JSON.stringify(value));

export type ShownField = { readonly name: string; readonly text: string };
export type ShownLine = {
  readonly message: string;
  readonly service: string;
  readonly fields: readonly ShownField[];
  readonly search: string;
};
const shown = new WeakMap<LogLine, ShownLine>();

/** Search looks in the texts as they are drawn. */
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

export type SearchTerm = {
  readonly key: string | null;
  readonly value: string;
  readonly raw: string;
};

/** Reads `payments "too long" level:error order:"ord 5"`. A line has to match all of it. */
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

export const wordsIn = (search: string): string[] =>
  readSearch(search).flatMap(({ key, value }) => (key === null ? [value] : []));

const LONGEST_VALUE = 120;
export function searchFor(name: string, text: string): string {
  // A quote or a new line cannot be typed inside of quotes. The start is enough.
  const start = clipText(text.split(/["\n\r]/, 1)[0]!, LONGEST_VALUE).text;
  const value = start === "" || /\s/.test(start) ? `"${start}"` : start;
  // In a search, `level:` and `service:` are about the line and not about a field.
  return /[\s":]|^$|^(level|service)$/i.test(name) ? value : `${name}:${value}`;
}

export const traceOf = (line: LogLine): ShownField | null =>
  shownLine(line).fields.find(
    ({ name, text }) => text !== "" && /^trace(_?id)?$/i.test(name),
  ) ?? null;
export const traceUrlOf = (template: string, trace: string): string =>
  template.replaceAll("{trace}", () =>
    // Half of a character pair cannot be encoded.
    encodeURIComponent(trace.replace(/\p{Surrogate}/gu, "\ufffd")),
  );

/** Newest first. Of two at the same moment, the one that came last. */
export const newestFirst = (lines: readonly LogLine[]): LogLine[] =>
  [...uniqueById(lines)].reverse().sort((a, b) => b.at - a.at);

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

export type LogRow = {
  readonly line: LogLine;
  readonly times: number;
  readonly firstAt: number;
  /** Stays while the line repeats, so the row stays too. */
  readonly key: string;
};

const isRepeat = (line: LogLine, last: LogLine): boolean =>
  (line.level === "warn" || line.level === "error") &&
  line.level === last.level &&
  line.message === last.message &&
  line.service === last.service;

/** Where the open row goes when it closes: a repeat folds into the row above. */
export const rowOnClose = (rows: readonly LogRow[], open: number): number =>
  open > 0 && isRepeat(rows[open]!.line, rows[open - 1]!.line)
    ? open - 1
    : open;

/** An info line never folds, because it is there for its fields. The lines are the newest first. */
export function foldLines(
  lines: readonly LogLine[],
  openId: string | null = null,
): LogRow[] {
  const rows: LogRow[] = [];
  for (const line of lines) {
    const last = rows.at(-1);
    const repeats =
      last !== undefined && line.id !== openId && isRepeat(line, last.line);
    const row = { firstAt: line.at, key: line.id };
    if (repeats) {
      rows[rows.length - 1] = { ...last, times: last.times + 1, ...row };
    } else rows.push({ line, times: 1, ...row });
  }
  return rows;
}

export type NearLine = { readonly line: LogLine; readonly offset: string };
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

const ROW_CHARS = 400;
export const rowText = (text: string): string => clipText(text, ROW_CHARS).text;

/** An id of a trace is for a machine, and the error is in the message already. */
const NOT_IN_ROW = /^(trace|span)(_?id)?$|^(error|stack)$/i;
const IS_DURATION = /^(ms|duration_?ms)$/i;
const IN_ROW = 3;

export function summaryOf(line: LogLine): string[] {
  return shownLine(line)
    .fields.filter(({ name }) => !NOT_IN_ROW.test(name))
    .slice(0, IN_ROW)
    .map(({ name, text }) => {
      const isDuration = IS_DURATION.test(name) && text.trim() !== "";
      const ms = isDuration ? Number(text) : NaN;
      return Number.isFinite(ms)
        ? formatLatency(ms)
        : rowText(`${name}=${text}`);
    });
}

const HEADING_CHARS = 200;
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
export function fieldText(text: string): string {
  const { text: start, hidden } = clipText(text, VALUE_CHARS);
  return hidden > 0
    ? `${start}… and ${formatCount(hidden)} more characters`
    : start;
}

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
    counts: LEVELS.map((level) => ({
      level,
      on: !hidden.includes(level),
      count: view.outside
        ? "–"
        : formatCount(inside.reduce((sum, each) => sum + each[level], 0)),
    })),
    empty: most === 0 && buckets.every((each) => !each.missing),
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
