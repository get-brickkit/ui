import { formatLatency, revealHidden, type JsonValue } from "./format";
import type { RequestError } from "./requests";

export type SpanKind = "http" | "action" | "db" | "fetch" | "job";

export const SPAN_LABEL: Record<SpanKind, string> = {
  http: "Request",
  action: "Action",
  db: "Database",
  fetch: "Outgoing call",
  job: "Job",
};

/** One piece of work inside a request. */
export type TraceSpan = {
  id: string;
  /** Null for the first one. */
  parentId: string | null;
  name: string;
  kind: SpanKind;
  /** Epoch milliseconds. */
  startedAt: number;
  /** Null while it runs. */
  durationMs: number | null;
  error?: RequestError;
  attributes?: Record<string, JsonValue>;
};

/** Why a span stands on the first level although it names a parent. */
export type SpanCut = "missing" | "circle";
export const CUT_TEXT: Record<SpanCut, { title: string; says: string }> = {
  missing: {
    title: "The span that started this one is missing",
    says: "Its parent is missing",
  },
  circle: {
    title: "The span that started this one is below it",
    says: "Its parent is below it",
  },
};

/** A span with the spans it started. */
export type SpanNode = {
  value: string;
  label: string;
  /** For UI SDK, which wants them. `timeSpans` has the times. */
  start: 0;
  duration: 0;
  children?: SpanNode[];
  span: TraceSpan;
  cut: SpanCut | null;
};

/**
 * How many levels there are at most. What is further down stands side by side
 * on the last one, because UI SDK runs out of calls some thousand levels down.
 */
const DEEPEST = 100;

export type SpanTree = {
  roots: SpanNode[];
  /** Every span in the order of the rows, each one before those below it. */
  all: SpanNode[];
};

/**
 * The spans as a tree. A span whose parent is not there is a root, and so is
 * the first span of a circle, so no span is ever left out.
 *
 * The times are not in it. UI SDK indexes the whole tree again when it changes,
 * and the time of a running span changes twice a second.
 */
export function nestSpans(spans: readonly TraceSpan[]): SpanTree {
  // A span that came twice counts once, as it was the last time.
  const nodes = new Map(
    spans.map((span): [string, SpanNode] => [
      span.id,
      {
        value: span.id,
        label: span.name,
        start: 0,
        duration: 0,
        span,
        cut: null,
      },
    ]),
  );
  const byStart = (a: SpanNode, b: SpanNode) =>
    a.span.startedAt - b.span.startedAt;

  const roots: SpanNode[] = [];
  const below = new Map<string, SpanNode[]>();
  for (const node of [...nodes.values()].sort(byStart)) {
    const { parentId } = node.span;
    if (parentId === null || !nodes.has(parentId)) {
      node.cut = parentId === null ? null : "missing";
      roots.push(node);
      continue;
    }
    const siblings = below.get(parentId);
    if (siblings) siblings.push(node);
    else below.set(parentId, [node]);
  }

  // Lists and not calls, because calls run out in a very deep trace.
  const reached = new Set<SpanNode>();
  const reach = (from: readonly SpanNode[]) => {
    const next = [...from];
    for (let node = next.pop(); node; node = next.pop()) {
      reached.add(node);
      for (const child of below.get(node.value) ?? []) {
        if (!reached.has(child)) next.push(child);
      }
    }
  };
  reach(roots);
  // Nobody is above what is left, so it goes round in circles.
  for (const node of nodes.values()) {
    if (reached.has(node)) continue;
    node.cut = "circle";
    roots.push(node);
    reach([node]);
  }

  const all: SpanNode[] = [];
  const above: SpanNode[] = [];
  const next = roots
    .sort(byStart)
    .toReversed()
    .map((node) => ({ node, level: 0 }));
  for (let at = next.pop(); at; at = next.pop()) {
    const { node, level } = at;
    all.push(node);
    above[level] = node;
    if (level > 0) (above[level - 1]!.children ??= []).push(node);
    for (const child of below.get(node.value)?.toReversed() ?? []) {
      if (child.cut) continue;
      next.push({ node: child, level: Math.min(level + 1, DEEPEST) });
    }
  }
  return { roots, all };
}

/** A stretch of a bar, as shares of it. */
export type SpanPart = { from: number; to: number; waiting: boolean };
/** When a span ran, in milliseconds from the start of the trace. */
export type SpanTime = {
  start: number;
  duration: number;
  /** Where it works itself, and where it waits for what it started. */
  parts: SpanPart[];
};

/**
 * The times of every span. `now` is how far a running span has come. Without
 * it, that is the last thing the trace knows.
 */
export function timeSpans(
  { all }: SpanTree,
  now: number | null = null,
): { times: ReadonlyMap<string, SpanTime>; duration: number } {
  let first = Infinity;
  let last = now ?? -Infinity;
  for (const { span } of all) {
    first = Math.min(first, span.startedAt);
    last = Math.max(last, span.startedAt + (span.durationMs ?? 0));
  }
  let end = 0;
  const times = new Map<string, SpanTime>();
  const started = new Map<string, SpanTime[]>();
  // From the last one, so what a span started is there before it.
  for (const { value, span, cut } of all.toReversed()) {
    const start = span.startedAt - first;
    const duration = Math.max(0, span.durationMs ?? last - span.startedAt);
    const below = started.get(value)?.reverse() ?? [];
    const time = { start, duration, parts: partsOf(start, duration, below) };
    times.set(value, time);
    end = Math.max(end, start + duration);
    if (cut || span.parentId === null) continue;
    const siblings = started.get(span.parentId);
    if (siblings) siblings.push(time);
    else started.set(span.parentId, [time]);
  }
  return { times, duration: end };
}

/** Where a bar goes on the axis, as the variables that its class reads. */
export function barPlace({ start, duration }: SpanTime, whole: number) {
  const share = (ms: number) =>
    `${whole > 0 ? Math.round((ms / whole) * 1e6) / 1e4 : 0}%`;
  return {
    "--waterfall-start": share(start),
    "--waterfall-size": share(duration),
  };
}

/** Cuts a bar where the spans below it begin and end. */
function partsOf(
  start: number,
  duration: number,
  children: readonly SpanTime[],
): SpanPart[] {
  const parts: SpanPart[] = [];
  let at = 0;
  const add = (to: number, waiting: boolean) => {
    if (to <= at) return;
    const last = parts.at(-1);
    if (last?.waiting === waiting) last.to = to;
    else parts.push({ from: at, to, waiting });
    at = to;
  };
  if (duration > 0) {
    const share = (time: number) =>
      Math.min(1, Math.max(0, (time - start) / duration));
    for (const child of children) {
      add(share(child.start), false);
      add(share(child.start + child.duration), true);
    }
  }
  add(1, false);
  return parts;
}

/** The ids of every span that has others below it, to show the tree open. */
export const branchesOf = ({ all }: SpanTree): string[] =>
  all.filter((node) => node.children).map((node) => node.value);

/** How many rows to draw: enough for the span that starts open. */
export const rowsFor = (
  { all }: SpanTree,
  limit: number,
  spanId: string | null,
): number =>
  spanId === null
    ? limit
    : Math.max(limit, all.findIndex((node) => node.value === spanId) + 1);

/** A bar in words, for whoever cannot see it. */
export function barText(
  { span, cut }: SpanNode,
  { start, duration }: SpanTime,
): string {
  const took = formatLatency(duration);
  return [
    SPAN_LABEL[span.kind],
    `starts at ${formatLatency(start)}`,
    span.durationMs === null ? `still running after ${took}` : `takes ${took}`,
    span.error ? `failed: ${revealHidden(span.error.message)}` : null,
    cut ? CUT_TEXT[cut].says.toLowerCase() : null,
  ]
    .filter(Boolean)
    .join(", ");
}
