import { revealHidden, type JsonValue } from "./format";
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

/** A stretch of a bar, as shares of it. */
export type SpanPart = { from: number; to: number; waiting: boolean };

/** A span with the spans it started, in milliseconds from the start of the trace. */
export type SpanNode = {
  value: string;
  label: string;
  start: number;
  duration: number;
  children?: SpanNode[];
  span: TraceSpan;
  /** It names a parent that is not in the trace. */
  orphan: boolean;
  /** Where it works itself, and where it waits for what it started. */
  parts: SpanPart[];
};

export type Trace = { roots: SpanNode[]; duration: number };

/**
 * The spans as a tree. A span whose parent is not there is a root, and so is
 * the first span of a circle, so no span is ever left out. `now` is how far a
 * running span has come. Without it, that is the last thing the trace knows.
 */
export function spanTree(
  spans: readonly TraceSpan[],
  now: number | null = null,
): Trace {
  // A span that came twice counts once, as it was the last time.
  const byId = new Map(spans.map((span) => [span.id, span]));
  if (byId.size === 0) return { roots: [], duration: 0 };

  let first = Infinity;
  let last = now ?? -Infinity;
  const children = new Map<string | null, TraceSpan[]>();
  for (const span of byId.values()) {
    first = Math.min(first, span.startedAt);
    last = Math.max(last, span.startedAt + (span.durationMs ?? 0));
    const parent =
      span.parentId !== null && byId.has(span.parentId) ? span.parentId : null;
    const siblings = children.get(parent);
    if (siblings) siblings.push(span);
    else children.set(parent, [span]);
  }

  const placed = new Set<string>();
  const place = (span: TraceSpan, orphan: boolean): SpanNode => {
    placed.add(span.id);
    const start = span.startedAt - first;
    const duration = Math.max(0, span.durationMs ?? last - span.startedAt);
    const nodes = (children.get(span.id) ?? [])
      .toSorted((a, b) => a.startedAt - b.startedAt)
      .filter((child) => !placed.has(child.id))
      .map((child) => place(child, false));
    return {
      value: span.id,
      label: span.name,
      start,
      duration,
      ...(nodes.length > 0 ? { children: nodes } : {}),
      span,
      orphan,
      parts: partsOf(start, duration, nodes),
    };
  };

  const roots = (children.get(null) ?? []).map((span) =>
    place(span, span.parentId !== null),
  );
  for (const span of byId.values()) {
    if (!placed.has(span.id)) roots.push(place(span, true));
  }
  roots.sort((a, b) => a.start - b.start);
  let end = 0;
  for (const { startedAt, durationMs } of byId.values()) {
    end = Math.max(
      end,
      (durationMs === null ? last : startedAt + durationMs) - first,
    );
  }
  return { roots, duration: end };
}

/** Cuts a bar where the spans below it begin and end. */
function partsOf(
  start: number,
  duration: number,
  children: readonly SpanNode[],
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
export function branchesOf(roots: readonly SpanNode[]): string[] {
  return roots.flatMap((node) =>
    node.children ? [node.value, ...branchesOf(node.children)] : [],
  );
}

/** A bar in words, for whoever cannot see it. The times are already text. */
export function barText(
  { span, orphan }: SpanNode,
  start: string,
  took: string,
): string {
  const running = span.durationMs === null;
  return [
    SPAN_LABEL[span.kind],
    `starts at ${start}`,
    running ? `still running after ${took}` : `takes ${took}`,
    span.error ? `failed: ${revealHidden(span.error.message)}` : null,
    orphan ? "its parent is missing" : null,
  ]
    .filter(Boolean)
    .join(", ");
}
