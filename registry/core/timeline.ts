import { approvalOf } from "./approval";
import { formatDuration } from "./format";
import { isOpen, isRunOver, type RunState, type ToolCall } from "./run-state";
import {
  attemptsOf,
  callTitle,
  toolStatusView,
  type StatusView,
} from "./tool-view";

/** `span` is the time a step covers with everything nested in it. */
export type SegmentKind =
  | "span"
  | "writing"
  | "approval"
  | "running"
  | "backoff";

export type Segment = {
  kind: SegmentKind;
  /** Milliseconds from the start of the run. */
  start: number;
  duration: number;
  /** Still going, so its end moves. */
  live: boolean;
  failed: boolean;
};

/** One row: a message, a tool call or an attempt. */
export type TimelineRow = {
  value: string;
  label: string;
  start: number;
  duration: number;
  kind: "message" | "tool" | "attempt";
  status: StatusView;
  live: boolean;
  segments: Segment[];
  children?: TimelineRow[];
};

export type Timeline = {
  rows: TimelineRow[];
  /**
   * The same tree with names only, for UI SDK's Waterfall. It indexes all of
   * its items again when they change, and the times change twice a second. The
   * rows draw and describe the times themselves.
   */
  tree: TreeRow[];
  range: [number, number];
};
export type TreeRow = {
  value: string;
  label: string;
  start: number;
  duration: number;
  children?: TreeRow[];
};

const treeOf = (rows: readonly TimelineRow[]): TreeRow[] =>
  rows.map(({ value, label, children }) => ({
    value,
    label,
    start: 0,
    duration: 0,
    ...(children ? { children: treeOf(children) } : {}),
  }));

/** Every row by its value, to draw the visible ones. */
export function indexRows(
  rows: readonly TimelineRow[],
): ReadonlyMap<string, TimelineRow> {
  const index = new Map<string, TimelineRow>();
  const visit = (row: TimelineRow) => {
    index.set(row.value, row);
    row.children?.forEach(visit);
  };
  rows.forEach(visit);
  return index;
}

export const messageRow = (messageId: string) => `message:${messageId}`;
export const toolRow = (callId: string) => `tool:${callId}`;

/**
 * Lays a run out on one time axis. `now` is null until the page is live in the
 * browser; open steps then end at the last event, so the server and the first
 * client render agree.
 */
export function buildTimeline(
  run: RunState,
  now: number | null,
): Omit<Timeline, "tree"> {
  const origin = run.startedAt ?? run.items[0]?.startedAt ?? 0;
  const last = run.updatedAt ?? origin;
  const end = isRunOver(run) ? last : Math.max(last, now ?? last);

  const rows: TimelineRow[] = [];
  const byValue = new Map<string, TimelineRow>();
  const parents = new Map<TimelineRow, TimelineRow>();

  const segment = (
    kind: SegmentKind,
    from: number,
    to: number | null,
    failed = false,
  ): Segment => ({
    kind,
    start: from - origin,
    duration: Math.max(0, (to ?? end) - from),
    live: to === null,
    failed,
  });

  for (const item of run.items) {
    let row: TimelineRow;
    let parent: TimelineRow | undefined;
    if (item.kind === "message") {
      const text = item.text.trim();
      const live = !isRunOver(run) && item === run.items.at(-1);
      row = {
        value: messageRow(item.messageId),
        label: firstSentence(text) || "Assistant message",
        kind: "message",
        start: item.startedAt - origin,
        duration: item.updatedAt - item.startedAt,
        status: live
          ? { label: "Writing", tone: "running" }
          : { label: "Done", tone: "good" },
        live,
        segments: [segment("writing", item.startedAt, item.updatedAt)],
      };
    } else {
      row = toolTimelineRow(item, segment, end - origin, origin);
      // Only a row that came before can be the parent, so there are no loops.
      parent =
        (item.parentCallId === null
          ? undefined
          : byValue.get(toolRow(item.parentCallId))) ??
        (item.messageId === null
          ? undefined
          : byValue.get(messageRow(item.messageId)));
    }
    byValue.set(row.value, row);
    if (parent) {
      (parent.children ??= []).push(row);
      parents.set(row, parent);
      // A step lasts as long as what it started.
      const rowEnd = row.start + row.duration;
      for (let up: TimelineRow | undefined = parent; up; up = parents.get(up)) {
        up.live ||= row.live;
        up.duration = Math.max(up.duration, rowEnd - up.start);
      }
    } else {
      rows.push(row);
    }
  }

  for (const row of byValue.values()) {
    if (row.kind !== "message" || !row.children) continue;
    row.segments.unshift({
      kind: "span",
      start: row.start,
      duration: row.duration,
      live: row.live,
      failed: false,
    });
    if (row.live) row.status = { label: "In progress", tone: "running" };
  }

  const total = Math.max(1, end - origin);
  return { rows, range: [0, isRunOver(run) ? total : roomFor(total)] };
}

/**
 * Lays the same run out again and again. A row that did not change is the same
 * object as last time, so a view can skip it: in a long run almost every update
 * is about one row.
 */
export function createTimeline(): (
  run: RunState,
  now: number | null,
) => Timeline {
  let last: Timeline = { rows: [], tree: [], range: [0, 1] };
  return (run, now) => {
    const next = buildTimeline(run, now);
    const [from, to] = next.range;
    const sameRange = last.range[0] === from && last.range[1] === to;
    const rows = keepSame(last.rows, next.rows);
    if (!sameRange || rows !== last.rows) {
      last = {
        rows,
        tree: keepSame(last.tree, treeOf(rows)),
        range: sameRange ? last.range : next.range,
      };
    }
    return last;
  };
}

/** `after`, with every part that equals its place in `before` taken from there. */
function keepSame<T>(before: T | undefined, after: T): T {
  if (Object.is(before, after)) return after;
  if (
    typeof before !== "object" ||
    typeof after !== "object" ||
    before === null ||
    after === null ||
    Array.isArray(before) !== Array.isArray(after)
  ) {
    return after;
  }
  const old = before as Record<string, unknown>;
  const kept = after as Record<string, unknown>;
  const keys = Object.keys(kept);
  let same = keys.length === Object.keys(old).length;
  for (const key of keys) {
    kept[key] = keepSame(old[key], kept[key]);
    if (!Object.is(old[key], kept[key])) same = false;
  }
  return same ? before : after;
}

/**
 * The next round number up. While a run is live the axis ends there, so bars
 * grow in place and the scale changes now and then instead of on every tick.
 */
function roomFor(total: number): number {
  const power = 10 ** Math.floor(Math.log10(total));
  const step = [1, 1.5, 2, 3, 5, 7.5].find((each) => each * power >= total);
  return Math.max(5000, (step ?? 10) * power);
}

function toolTimelineRow(
  call: ToolCall,
  segment: (
    kind: SegmentKind,
    from: number,
    to: number | null,
    failed?: boolean,
  ) => Segment,
  end: number,
  origin: number,
): TimelineRow {
  const { status } = call;
  const endedAt = isOpen(status) ? null : status.endedAt;
  const attempts = attemptsOf(status);
  const approval = approvalOf(status);
  const value = toolRow(call.callId);

  const written =
    approval?.request.requestedAt ?? attempts[0]?.startedAt ?? endedAt;
  const segments = [segment("writing", call.startedAt, written)];
  if (approval) {
    segments.push(
      segment(
        "approval",
        approval.request.requestedAt,
        approval.decided?.decidedAt ?? endedAt,
      ),
    );
  }
  attempts.forEach((attempt, index) => {
    segments.push(
      segment(
        "running",
        attempt.startedAt,
        attempt.endedAt,
        attempt.result === "failed",
      ),
    );
    const next = attempts[index + 1];
    if (next && attempt.endedAt !== null) {
      segments.push(segment("backoff", attempt.endedAt, next.startedAt));
    }
  });
  const lastEnd = attempts.at(-1)?.endedAt;
  const retrying =
    status.type === "retrying" ||
    (status.type === "stopped" && status.from.type === "retrying");
  if (retrying && lastEnd) segments.push(segment("backoff", lastEnd, endedAt));

  const start = call.startedAt - origin;
  const row: TimelineRow = {
    value,
    label: callTitle(call),
    kind: "tool",
    start,
    duration: Math.max(0, (endedAt === null ? end : endedAt - origin) - start),
    status: toolStatusView(status, null),
    live: endedAt === null,
    segments,
  };
  // One attempt is the call itself. Several are worth a row each.
  if (attempts.length > 1 || retrying) {
    row.children = attempts.map((attempt) => {
      const bar = segment(
        "running",
        attempt.startedAt,
        attempt.endedAt,
        attempt.result === "failed",
      );
      return {
        value: `attempt:${attempt.number}:${call.callId}`,
        label: `Attempt ${attempt.number}`,
        kind: "attempt",
        start: bar.start,
        duration: bar.duration,
        status: ATTEMPT_STATUS[attempt.result],
        live: attempt.endedAt === null,
        segments: [bar],
      };
    });
  }
  return row;
}

const ATTEMPT_STATUS: Record<
  ReturnType<typeof attemptsOf>[number]["result"],
  StatusView
> = {
  running: { label: "Running", tone: "running" },
  failed: { label: "Failed", tone: "bad" },
  succeeded: { label: "Done", tone: "good" },
  stopped: { label: "Stopped", tone: "muted" },
};

/** The message or call a row belongs to. An attempt belongs to its call. */
export function itemOfRow(
  run: RunState,
  value: string,
): RunState["items"][number] | undefined {
  const [kind, ...rest] = value.split(":");
  const id = kind === "attempt" ? rest.slice(1).join(":") : rest.join(":");
  return run.items.find((item) =>
    item.kind === "message"
      ? kind === "message" && item.messageId === id
      : kind !== "message" && item.callId === id,
  );
}

/** Every row that has children, to open the tree fully. */
export function branchValues(rows: readonly TimelineRow[]): string[] {
  return rows.flatMap((row) =>
    row.children ? [row.value, ...branchValues(row.children)] : [],
  );
}

/** The first sentence, or as much as a row could show. */
function firstSentence(text: string): string {
  const line = text.split("\n", 1)[0]!.slice(0, 200);
  return /^.+?[.!?](?=\s)/.exec(line)?.[0] ?? line;
}

/**
 * Where a segment goes in its row. A live one gets a track to the end of the
 * axis and slides out along it, so it grows with a transform and no layout.
 */
export function segmentStyle(
  segment: Segment,
  [from, to]: [number, number],
): { left: string; width: string; fill: string | null } {
  const share = (ms: number) => (ms / (to - from)) * 100;
  const left = share(segment.start - from);
  const width = share(segment.duration);
  const css = (value: number) => `${value.toFixed(3)}%`;
  if (!segment.live) {
    return { left: css(left), width: css(width), fill: null };
  }
  const track = Math.max(0.001, 100 - left);
  return {
    left: css(left),
    width: css(track),
    fill: `translateX(${css((width / track) * 100 - 100)})`,
  };
}

/** The kinds of bar this run has, for the legend. */
export function segmentKinds(
  rows: readonly TimelineRow[],
): ReadonlySet<SegmentKind | "failed"> {
  const kinds = new Set<SegmentKind | "failed">();
  const visit = (row: TimelineRow) => {
    for (const segment of row.segments) {
      kinds.add(segment.failed ? "failed" : segment.kind);
    }
    row.children?.forEach(visit);
  };
  rows.forEach(visit);
  return kinds;
}

/** What a screen reader hears for a row's bar. */
export function barLabel(row: TimelineRow): string {
  const said = [
    row.status.label,
    `started at ${formatDuration(row.start)}`,
    `${row.live ? "so far" : "took"} ${formatDuration(row.duration)}`,
  ];
  const waited = (kind: SegmentKind) =>
    row.segments
      .filter((segment) => segment.kind === kind)
      .reduce((sum, segment) => sum + segment.duration, 0);
  const approval = waited("approval");
  const backoff = waited("backoff");
  if (approval > 0) {
    said.push(`${formatDuration(approval)} waiting for approval`);
  }
  if (backoff > 0) said.push(`${formatDuration(backoff)} waiting to retry`);
  return said.join(", ");
}
