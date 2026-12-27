/*
 * The worst data an item can be given that is still real: names without a
 * space, text that runs the other way, thousands of rows, megabytes of output.
 * `scripts/check-browser.ts` renders all of it.
 */
import type { EvalResult } from "../registry/core/eval";
import {
  bucketRequests,
  filterGroups,
  NO_FILTERS,
  type ApiRequest,
} from "../registry/core/requests";
import type { TraceSpan } from "../registry/core/spans";
import type { McpServer } from "../registry/core/mcp";
import type { RunEvent, RunEventBody } from "../registry/core/run-events";
import {
  emptyRun,
  reduceRun,
  type RunState,
  type ToolCall,
} from "../registry/core/run-state";
import { WORST_API } from "./worst-api";
import { WORST_JOBS } from "./worst-jobs";
import { WORST_LOGS } from "./worst-logs";
import { WORST_UPTIME } from "./worst-uptime";

const T = 1_766_400_000_000;
/** A year later, and not the clock: a minute that passes is not a difference. */
const LATER = T + 366 * 86_400_000;
const UNBROKEN = "infrastructure_".repeat(27).slice(0, 400);
const ARABIC = "إعادة نشر خدمة الدفع إلى الإصدار السابق";
const NAMES = [
  UNBROKEN,
  ARABIC,
  "👩🏽‍💻 Übersetzungs­prüfung für die Benachrichtigungseinstellungen",
  "",
  "x",
  "<script>alert(1)</script> &amp; **bold**",
  "Line one\nLine two",
];

const run = (bodies: Array<RunEventBody & { at?: number }>): RunState =>
  bodies
    .map((body, index): RunEvent => ({
      seq: index + 1,
      at: T + index * 100,
      ...body,
    }))
    .reduce(reduceRun, emptyRun("run_worst"));

const callNamed = (callId: string, title: string): RunEventBody => ({
  type: "tool.started",
  callId,
  name: "shell.exec",
  title,
});

const awkwardApproval = run([
  { type: "run.started", title: UNBROKEN },
  { type: "text.delta", messageId: "m1", delta: ARABIC },
  ...NAMES.map((name, index) => callNamed(`c${index}`, name)),
  {
    type: "tool.input.completed",
    callId: "c0",
    input: {
      [UNBROKEN]: UNBROKEN,
      command: `rm -rf /tmp/${"build/".repeat(60)}\ncurl https://example.test`,
      "": "",
      ["__proto__"]: "kept",
      nested: { list: [1, 2, { deep: [null, true, "x"] }] },
      hidden: "safe\u202E\u200Bgnp.exe",
      count: 0,
    },
  },
  {
    type: "approval.requested",
    callId: "c0",
    summary: `${UNBROKEN} ${ARABIC}`,
    risk: "high",
    expiresAt: T + 100 * 3_600_000,
  },
]);
const awkwardCall = awkwardApproval.items.find(
  (item): item is ToolCall => item.kind === "tool",
)!;

/** 200 steps in 20 turns, some of them retried. */
const longRun = run([
  { type: "run.started", title: "Migrate every service" },
  ...Array.from({ length: 20 }, (_, turn): RunEventBody[] => [
    {
      type: "text.delta",
      messageId: `m${turn}`,
      delta: `Turn ${turn + 1}. I will move the next nine services.`,
    },
    ...Array.from({ length: 9 }, (_, index): RunEventBody[] => {
      const callId = `t${turn}-${index}`;
      const fails = index % 4 === 0;
      return [
        {
          type: "tool.started",
          callId,
          name: "service.migrate",
          title: `Migrate service ${turn * 9 + index + 1}`,
          messageId: `m${turn}`,
        },
        { type: "tool.input.completed", callId, input: { service: callId } },
        { type: "tool.attempt.started", callId, attempt: 1 },
        ...(fails
          ? ([
              {
                type: "tool.attempt.failed",
                callId,
                attempt: 1,
                error: "timeout",
                retryAt: T,
              },
              { type: "tool.attempt.started", callId, attempt: 2 },
            ] as RunEventBody[])
          : []),
        ...(turn === 19 && index === 8
          ? []
          : ([
              {
                type: "tool.attempt.succeeded",
                callId,
                attempt: fails ? 2 : 1,
                output: "ok",
              },
            ] as RunEventBody[])),
      ];
    }).flat(),
  ]).flat(),
]);

const FIVE_MEGABYTES = "0123456789abcdef".repeat(327_680);

const models = Array.from({ length: 6 }, (_, index) => ({
  id: `m${index}`,
  label: index === 0 ? UNBROKEN : `model-${index}`,
}));
const manyCases = Array.from({ length: 1000 }, (_, index) => ({
  id: `case-${index}`,
  name: NAMES[index] ?? `Case ${index + 1}`,
  input: index,
}));
const manyResults = manyCases.flatMap((each, row) =>
  models.flatMap((model, column): EvalResult[] => {
    const cell = { caseId: each.id, columnId: model.id };
    const kind = (row * 7 + column * 3) % 10;
    if (kind === 0) return [];
    if (kind === 1) return [{ ...cell, status: "running" }];
    if (kind === 2) return [{ ...cell, status: "error", error: UNBROKEN }];
    if (kind < 5) {
      return [{ ...cell, status: "fail", actual: UNBROKEN, score: 0.1 }];
    }
    return [{ ...cell, status: "pass", actual: "", score: 1 }];
  }),
);

const manyTools: McpServer[] = [
  {
    id: "big",
    name: UNBROKEN,
    status: { type: "connected" },
    tools: Array.from({ length: 50 }, (_, index) => ({
      name: index === 0 ? UNBROKEN : `tool_${index}`,
      title: ARABIC,
      description: `${UNBROKEN} ${"A long description. ".repeat(60)}`,
      inputSchema: {
        type: "object",
        required: [UNBROKEN],
        properties: {
          [UNBROKEN]: { type: "string", description: UNBROKEN },
          ["__proto__"]: { type: "string" },
          pick: { enum: [UNBROKEN, ARABIC, "", 0, null] },
          many: Object.fromEntries([["type", "integer"]]),
        },
      },
    })),
  },
  {
    id: "down",
    name: ARABIC,
    status: { type: "failed", error: UNBROKEN },
    tools: [],
  },
];

/** Requests with a bit of everything, the newest first. */
const manyRequests = (count: number): ApiRequest[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `req ${count - index}`,
    startedAt: T - index * 900,
    durationMs: index % 97 === 0 ? null : ((index * 7919) % 1400) + 1,
    method: ["GET", "POST", "PATCH", "DELETE"][index % 4]!,
    route: `/api/${["orders", "cart", "products"][index % 3]}/:id`,
    status: index % 97 === 0 ? null : index % 13 === 0 ? 500 : 200,
    service: ["orders", "cart", "catalog"][index % 3]!,
    handler: "orders.place",
    ...(index % 13 === 0 ? { error: { message: "It broke" } } : {}),
  }));
const awkwardRequests: ApiRequest[] = NAMES.map((name, index) => ({
  id: `${index} ${name}`,
  startedAt: T - index * 86_400_000,
  durationMs: [0, 0.2, 5, 65_000, 90_000_000, null, 12][index]!,
  method: ["PROPFIND", "", "GET", "OPTIONS", "x", "DELETE", "POST"][index]!,
  route: name,
  status: [200, null, 999, 100, 404, null, 500][index]!,
  service: name,
  handler: name,
  traceId: name,
  error: { name, message: name, stack: `${UNBROKEN}\n`.repeat(40) },
}));
const manySpans = (count: number): TraceSpan[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `s${index}`,
    parentId: index === 0 ? null : `s${Math.floor((index - 1) / 3)}`,
    name: `step ${index}`,
    kind: (["db", "fetch", "job", "action"] as const)[index % 4]!,
    startedAt: T + index,
    durationMs: count * 2 - index,
  }));
const deepSpans = (count: number): TraceSpan[] =>
  Array.from({ length: count }, (_, index) => ({
    id: `s${index}`,
    parentId: index === 0 ? null : `s${index - 1}`,
    name: `level ${index}`,
    kind: "action",
    startedAt: T + index,
    durationMs: count * 2 - index * 2,
  }));
const awkwardSpans: TraceSpan[] = [
  ...NAMES.map((name, index): TraceSpan => ({
    id: `n${index}`,
    // Each inside the one before, and the first without its parent.
    parentId: index === 0 ? "lost" : `n${index - 1}`,
    name,
    kind: "db",
    startedAt: T + index * 10,
    durationMs: index === 6 ? 0 : 500 - index * 60,
    error: { name, message: name },
    attributes: { [UNBROKEN]: UNBROKEN, [ARABIC]: ARABIC },
  })),
  ...Array.from({ length: 24 }, (_, index): TraceSpan => ({
    id: `d${index}`,
    parentId: index === 0 ? "n0" : `d${index - 1}`,
    name: `very deep ${index}`,
    kind: "fetch",
    startedAt: T + index,
    durationMs: 200 - index,
  })),
];
const awkwardFilters = {
  ...NO_FILTERS,
  search: UNBROKEN,
  service: [UNBROKEN, "gone"],
};
const day = { from: T - 86_400_000, to: T };

export const WORST: Record<string, Record<string, unknown>> = {
  ...WORST_API,
  ...WORST_JOBS,
  ...WORST_LOGS,
  ...WORST_UPTIME,
  "traffic-chart": {
    "300 buckets": {
      buckets: bucketRequests(manyRequests(10_000), day, 288_000, [
        { from: day.from, to: day.from + 9e6 },
      ]),
      bucketMs: 288_000,
      firstWindow: { from: T - 9e6, to: T - 3e6 },
    },
    "millions of requests": {
      buckets: Array.from({ length: 48 }, (_, index) => ({
        at: T + index * 15_000,
        ok: 12_345_678 + index,
        client: 1,
        server: index === 9 ? 1 : 0,
        running: 0,
        missing: false,
      })),
      bucketMs: 15_000,
    },
    "one bucket": {
      buckets: bucketRequests(awkwardRequests, { from: T, to: T + 1 }, 1),
      bucketMs: 1,
    },
  },
  "request-log": {
    "10000 requests": {
      requests: manyRequests(10_000),
      total: 10_000,
      now: LATER,
    },
    "awkward text": {
      requests: awkwardRequests,
      total: 1_234_567,
      error: UNBROKEN,
      now: LATER,
    },
  },
  "filter-panel": {
    "awkward text": {
      groups: filterGroups(awkwardRequests, awkwardFilters),
      first: awkwardFilters,
    },
  },
  "trace-waterfall": {
    "2000 spans": { spans: manySpans(2000) },
    // It is the 617th row.
    "2000 spans, one open": { spans: manySpans(2000), defaultSpanId: "s500" },
    "10000 levels": { spans: deepSpans(10_000) },
    "awkward text": {
      spans: awkwardSpans,
      label: UNBROKEN,
      defaultSpanId: "n0",
    },
  },
  "request-details": {
    "awkward text": {
      request: awkwardRequests[0],
      logs: NAMES.map((message, index) => ({
        id: String(index),
        at: T + index * 1e7,
        level: "error",
        message,
      })),
      error: UNBROKEN,
    },
    "2000 log lines": {
      request: awkwardRequests[1],
      logs: Array.from({ length: 2000 }, (_, index) => ({
        id: String(index),
        at: T + index,
        level: "info",
        message: `line ${index}`,
      })),
    },
  },
  "metric-card": {
    "awkward text": {
      label: UNBROKEN,
      value: 123_456_789_012,
      note: UNBROKEN,
      history: [null, 5, null, 5, null],
    },
    "failed with a long reason": {
      label: ARABIC,
      value: null,
      error: UNBROKEN,
    },
  },
  "approval-card": { awkward: { call: awkwardCall, now: T } },
  "tool-call": {
    awkward: { call: awkwardCall, defaultOpen: true, now: T + 9_999_999 },
    "5 MB output": {
      defaultOpen: true,
      call: {
        ...awkwardCall,
        title: "Dump the table",
        status: {
          type: "succeeded",
          input: {},
          approval: null,
          failures: [],
          current: { number: 1, startedAt: T },
          output: FIVE_MEGABYTES,
          endedAt: T + 5000,
        },
      },
    },
  },
  "run-timeline": {
    awkward: { run: awkwardApproval, now: T + 5000 },
    "200 steps": { run: longRun, now: T + 200_000 },
  },
  "agent-run-screen": {
    awkward: {
      run: awkwardApproval,
      connection: {
        status: "reconnecting",
        reason: "error",
        message: UNBROKEN,
        attempt: 999,
        since: T,
        retryAt: null,
      },
      now: T + 5000,
    },
    "200 steps": {
      run: longRun,
      connection: { status: "live" },
      now: T + 200_000,
    },
  },
  "eval-table": {
    "1000 cases": {
      cases: manyCases,
      columns: models,
      results: manyResults,
      defaultCaseId: "case-1",
    },
  },
  "mcp-inspector": {
    "50 tools": {
      servers: manyTools,
      defaultSelection: { serverId: "big", toolName: UNBROKEN },
      call: {
        status: "done",
        durationMs: 0,
        result: { isError: true, content: [{ type: "text", text: "" }] },
      },
    },
  },
};
