/*
 * Everything the registry serves. An item with a `group` also has a page, a
 * card in the gallery and a place in the sidebar, in the order of this file.
 * Its npm packages and the items it needs are read from its imports.
 */

/** Groups in the order the sidebar and the gallery show them. */
export const GROUPS = { requests: "Requests" } as const;
export type Group = keyof typeof GROUPS;

export type CatalogItem = {
  name: string;
  type:
    | "registry:lib"
    | "registry:ui"
    | "registry:component"
    | "registry:block";
  title: string;
  /** One sentence. The page, the gallery, search and llms.txt use it. */
  description: string;
  group?: Group;
  /** `core/x.ts` is in registry/core, and the rest is in registry/react. */
  files: string[];
};

export const CATALOG: CatalogItem[] = [
  {
    name: "traffic-chart",
    type: "registry:component",
    group: "requests",
    title: "Traffic chart",
    description:
      "Requests over time by outcome, where dragging across the bars chooses a window of time.",
    files: ["traffic-chart.tsx", "core/traffic.ts", "core/traffic-styles.ts"],
  },
  {
    name: "request-log",
    type: "registry:component",
    group: "requests",
    title: "Request log",
    description:
      "A live list of requests that holds still while you are in it, and stays smooth with ten thousand rows.",
    files: [
      "request-log.tsx",
      "core/request-log.ts",
      "core/request-log-styles.ts",
    ],
  },
  {
    name: "filter-panel",
    type: "registry:component",
    group: "requests",
    title: "Filter panel",
    description:
      "A search and lists of options, each with the number of requests you would get by choosing it.",
    files: ["filter-panel.tsx", "core/filter-styles.ts"],
  },
  {
    name: "trace-waterfall",
    type: "registry:component",
    group: "requests",
    title: "Trace waterfall",
    description:
      "The spans of one request on one time axis, nested, with where each one worked and where it waited.",
    files: ["trace-waterfall.tsx", "core/waterfall-styles.ts"],
  },
  {
    name: "request-details",
    type: "registry:component",
    group: "requests",
    title: "Request details",
    description:
      "The facts, the error with its stack and the log lines of one request, ready to copy.",
    files: ["request-details.tsx", "core/details-styles.ts"],
  },
  {
    name: "metric-card",
    type: "registry:component",
    group: "requests",
    title: "Metric card",
    description: "One number with its label and a small history.",
    files: ["metric-card.tsx", "core/metric.ts"],
  },
  {
    name: "agent-run-screen",
    type: "registry:block",
    title: "Agent run screen",
    description:
      "The whole screen for one run: its status and connection, pending approvals, the timeline, and the step you select.",
    files: ["agent-run-screen.tsx", "core/screen-styles.ts"],
  },
  {
    name: "approval-card",
    type: "registry:component",
    title: "Approval card",
    description:
      "A tool call that waits for a person: what it will do, its arguments, its risk, and how long is left to decide.",
    files: ["approval-card.tsx", "core/approval-styles.ts"],
  },
  {
    name: "tool-call",
    type: "registry:component",
    title: "Tool call",
    description:
      "One tool call in full: arguments while they are still being written, every attempt with its error, the output and the time it took.",
    files: ["tool-call.tsx", "core/tool-call-styles.ts"],
  },
  {
    name: "run-timeline",
    type: "registry:component",
    title: "Run timeline",
    description:
      "A run on one time axis, with nested tool calls, a bar for each retry, and approval time drawn apart from running time.",
    files: ["run-timeline.tsx", "core/timeline.ts", "core/timeline-styles.ts"],
  },
  {
    name: "eval-table",
    type: "registry:component",
    title: "Eval table",
    description:
      "Eval cases by run or model, with pass rates that count finished cases only, and regressions against a baseline.",
    files: ["eval-table.tsx", "core/eval.ts", "core/eval-styles.ts"],
  },
  {
    name: "mcp-inspector",
    type: "registry:component",
    title: "MCP inspector",
    description:
      "MCP servers and their tools, with a form made from each tool's JSON Schema to call it and see what comes back.",
    files: ["mcp-inspector.tsx", "core/mcp.ts", "core/mcp-styles.ts"],
  },
  {
    name: "agent-run",
    type: "registry:lib",
    title: "Agent run",
    description:
      "Follows one agent run over any transport, and ends in the same state after lost, repeated or reordered events and page refreshes.",
    files: [
      "use-agent-run.ts",
      "core/run-events.ts",
      "core/run-state.ts",
      "core/run-controller.ts",
      "core/approval.ts",
      "core/tool-view.ts",
    ],
  },

  // Parts the items above are made of.
  {
    name: "request-data",
    type: "registry:lib",
    title: "Request data",
    description:
      "The shape of a request, a span and a log line, with the functions that filter, count and nest them.",
    files: ["core/requests.ts", "core/spans.ts"],
  },
  {
    name: "brick-lib",
    type: "registry:lib",
    title: "Shared helpers",
    description:
      "Durations, partial JSON, the shared clock and the class names that every Brick UI item uses.",
    files: [
      "use-now.ts",
      "core/format.ts",
      "core/partial-json.ts",
      "core/tone.ts",
      "core/styles.ts",
      "core/clock.ts",
    ],
  },
  {
    name: "button",
    type: "registry:ui",
    title: "Button",
    description: "A button with three looks and four sizes.",
    files: ["button.tsx"],
  },
  {
    name: "status",
    type: "registry:ui",
    title: "Status",
    description: "A state in words with an icon.",
    files: ["status.tsx"],
  },
  {
    name: "notice",
    type: "registry:ui",
    title: "Notice",
    description: "The empty, failed and loading states.",
    files: ["notice.tsx"],
  },
  {
    name: "input",
    type: "registry:ui",
    title: "Input",
    description: "A text input and a textarea.",
    files: ["input.tsx"],
  },
  {
    name: "choice",
    type: "registry:ui",
    title: "Choice",
    description: "A select, a segmented control and a checkbox.",
    files: ["choice.tsx"],
  },
  {
    name: "text-block",
    type: "registry:ui",
    title: "Text block",
    description:
      "Untrusted text and JSON arguments as plain text, with copy, for output of any length.",
    files: ["text-block.tsx", "core/arguments.ts"],
  },
];

/**
 * The npm packages an item may import. UI SDK is a beta whose API can change
 * in any release, so it is exact. The install check runs against these.
 */
export const RANGES: Record<string, string> = {
  "@ui-sdk/core": "0.1.0-beta.26",
  "@ui-sdk/react": "0.1.0-beta.26",
  "lucide-react": "^1.95.0",
};
/** What an item may import from another registry, by the import and its address. */
export const REGISTRIES: Record<string, string> = {
  "@/lib/dither": "https://dithercn.dev/r/dither-core.json",
};
/** What a package needs beside it. */
export const PEERS: Record<string, string[]> = {
  "@ui-sdk/react": ["@ui-sdk/core"],
};

/** Beside the shadcn tokens, for "done" and "waiting". The site has its own. */
export const STATUS_COLOURS = {
  light: {
    "brick-good": "oklch(0.48 0.12 150)",
    "brick-waiting": "oklch(0.5 0.11 65)",
  },
  dark: {
    "brick-good": "oklch(0.78 0.13 150)",
    "brick-waiting": "oklch(0.8 0.12 75)",
  },
};
