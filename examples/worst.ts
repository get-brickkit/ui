/*
 * The worst data an item can be given that is still real: names without a
 * space, text that runs the other way, thousands of rows, megabytes of output.
 * `scripts/check-browser.ts` renders all of it.
 */
import type { EvalResult } from "../registry/core/eval";
import type { McpServer } from "../registry/core/mcp";
import type { RunEvent, RunEventBody } from "../registry/core/run-events";
import {
  emptyRun,
  reduceRun,
  type RunState,
  type ToolCall,
} from "../registry/core/run-state";
import type {
  AgentRunScreenState,
  ApprovalCardState,
  EvalTableState,
  McpInspectorState,
  RunTimelineState,
  ToolCallState,
} from "./states";

const T = 1_766_400_000_000;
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
      __proto__: "kept",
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
          __proto__: { type: "string" },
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

export const WORST: {
  "approval-card": Record<string, ApprovalCardState>;
  "tool-call": Record<string, ToolCallState>;
  "run-timeline": Record<string, RunTimelineState>;
  "agent-run-screen": Record<string, AgentRunScreenState>;
  "eval-table": Record<string, EvalTableState>;
  "mcp-inspector": Record<string, McpInspectorState>;
} = {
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
