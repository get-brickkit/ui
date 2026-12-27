/*
 * Every item, for React and for Effect. An item with a `group` is published,
 * with the parts it needs. It has a page, a card in the gallery and a place in
 * the sidebar, in the order of this file. Its npm packages and the items it needs are read from
 * its imports.
 */

/** Groups in the order the sidebar and the gallery show them. */
export const GROUPS = {
  requests: "Requests",
  logs: "Logs",
  api: "API",
  uptime: "Uptime",
  jobs: "Jobs",
  basics: "Basics",
} as const;
export type Group = keyof typeof GROUPS;

/** Every item has a version for each, in a catalog of its own. */
export const FRAMEWORKS = ["react", "effect"] as const;
export type Framework = (typeof FRAMEWORKS)[number];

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
  /** Makes it a kit, with a page at `/kits/<kit>`. */
  kit?: string;
  /** Its files in registry/core, for both frameworks. */
  core?: string[];
  /** Its files in registry/react and registry/effect. Without the list, the item is not in that catalog. */
  react?: string[];
  effect?: string[];
};

export const CATALOG: CatalogItem[] = [
  {
    name: "traffic-chart",
    type: "registry:component",
    group: "requests",
    title: "Traffic chart",
    description:
      "Requests over time by outcome, where dragging across the bars chooses a window of time.",
    core: ["traffic.ts", "traffic-styles.ts"],
    react: ["traffic-chart.tsx"],
    effect: ["traffic-chart.ts"],
  },
  {
    name: "request-log",
    type: "registry:component",
    group: "requests",
    title: "Request log",
    description:
      "A live list of requests that holds still while you are in it, and stays smooth with ten thousand rows.",
    core: ["request-log.ts", "request-log-styles.ts"],
    react: ["request-log.tsx"],
    effect: ["request-log.ts"],
  },
  {
    name: "filter-panel",
    type: "registry:component",
    group: "requests",
    title: "Filter panel",
    description:
      "A search and lists of options, each with the number of requests you would get by choosing it.",
    core: ["filter-styles.ts"],
    react: ["filter-panel.tsx"],
    effect: ["filter-panel.ts"],
  },
  {
    name: "trace-waterfall",
    type: "registry:component",
    group: "requests",
    title: "Trace waterfall",
    description:
      "The spans of one request on one time axis, nested, with where each one worked and where it waited.",
    core: ["waterfall-styles.ts"],
    react: ["trace-waterfall.tsx"],
    effect: ["trace-waterfall.ts"],
  },
  {
    name: "request-details",
    type: "registry:component",
    group: "requests",
    title: "Request details",
    description:
      "The facts, the error with its stack and the log lines of one request, ready to copy.",
    core: ["details-styles.ts"],
    react: ["request-details.tsx"],
    effect: ["request-details.ts"],
  },
  {
    name: "metric-card",
    type: "registry:component",
    group: "requests",
    title: "Metric card",
    description: "One number with its label and a small history.",
    core: ["metric.ts"],
    react: ["metric-card.tsx"],
    effect: ["metric-card.ts"],
  },
  {
    name: "log-volume",
    type: "registry:component",
    group: "logs",
    title: "Log volume",
    description:
      "How many lines each level has, over time, where dragging across the bars chooses a window of time.",
    core: ["log-volume-styles.ts"],
    react: ["log-volume.tsx"],
    effect: ["log-volume.ts"],
  },
  {
    name: "log-stream",
    type: "registry:component",
    group: "logs",
    title: "Log stream",
    description:
      "Log lines as they come in, which hold still while you read, fold what repeats and open in place.",
    core: ["log-stream.ts", "log-stream-styles.ts"],
    react: ["log-stream.tsx"],
    effect: ["log-stream.ts"],
  },
  {
    name: "endpoint-list",
    type: "registry:component",
    group: "api",
    title: "Endpoint list",
    description:
      "The endpoints of an API in their groups, with a search over methods, paths and titles.",
    core: ["endpoint-list.ts", "endpoint-list-styles.ts"],
    react: ["endpoint-list.tsx"],
    effect: ["endpoint-list.ts"],
  },
  {
    name: "request-form",
    type: "registry:component",
    group: "api",
    title: "Request form",
    description:
      "A form for any endpoint of an OpenAPI document, which checks the values and hands you the request.",
    core: ["request-form-styles.ts"],
    react: ["request-form.tsx"],
    effect: ["request-form.ts"],
  },
  {
    name: "code-samples",
    type: "registry:component",
    group: "api",
    title: "Code samples",
    description:
      "The code that makes a request, in ten languages, as it changes in the form.",
    core: [
      "api-samples.ts",
      "code-samples-styles.ts",
      "sample-parts.ts",
      "sample-csharp.ts",
      "sample-curl.ts",
      "sample-go.ts",
      "sample-java.ts",
      "sample-php.ts",
      "sample-python.ts",
      "sample-ruby.ts",
      "sample-rust.ts",
      "sample-swift.ts",
      "sample-typescript.ts",
    ],
    react: ["code-samples.tsx"],
    effect: ["code-samples.ts"],
  },
  {
    name: "response-viewer",
    type: "registry:component",
    group: "api",
    title: "Response viewer",
    description:
      "What a server answered: the status, where the time went, the headers and a body that folds.",
    core: ["wave.ts", "response-viewer-styles.ts"],
    react: ["response-viewer.tsx"],
    effect: ["response-viewer.ts"],
  },
  {
    name: "schema-viewer",
    type: "registry:component",
    group: "api",
    title: "Schema viewer",
    description:
      "The fields of a value with their types and limits, from the schema of an OpenAPI document.",
    core: ["schema-rows.ts", "schema-viewer-styles.ts"],
    react: ["schema-viewer.tsx"],
    effect: ["schema-viewer.ts"],
  },
  {
    name: "copy-type",
    type: "registry:component",
    group: "api",
    title: "Copy type",
    description:
      "Copies the type of a value, for TypeScript, Zod, Effect Schema or TypeBox.",
    core: ["api-types.ts", "copy-type-styles.ts"],
    react: ["copy-type.tsx"],
    effect: ["copy-type.ts"],
  },
  {
    name: "status-banner",
    type: "registry:component",
    group: "uptime",
    title: "Status banner",
    description:
      "One sentence that says how all the services are and since when, beside a field of dots.",
    core: ["dot-field.ts", "status-banner-styles.ts"],
    react: ["status-banner.tsx"],
    effect: ["status-banner.ts"],
  },
  {
    name: "service-list",
    type: "registry:component",
    group: "uptime",
    title: "Service list",
    description:
      "Services with 90 days, their uptime and their state, where the ones in trouble come first.",
    core: ["service-list.ts", "service-list-styles.ts"],
    react: ["service-list.tsx"],
    effect: ["service-list.ts"],
  },
  {
    name: "response-chart",
    type: "registry:component",
    group: "uptime",
    title: "Response chart",
    description:
      "How long a service takes to answer over a day, with its outages and with gaps as gaps.",
    core: ["response-chart-styles.ts"],
    react: ["response-chart.tsx"],
    effect: ["response-chart.ts"],
  },
  {
    name: "incident-timeline",
    type: "registry:component",
    group: "uptime",
    title: "Incident timeline",
    description:
      "What went wrong step by step, the newest first, with how long it has lasted so far.",
    core: ["incident-timeline-styles.ts"],
    react: ["incident-timeline.tsx"],
    effect: ["incident-timeline.ts"],
  },
  {
    name: "queue-overview",
    type: "registry:component",
    group: "jobs",
    title: "Queue overview",
    description:
      "How far behind each queue is, with what waited over the last minutes and a way to pause it.",
    core: ["queue-overview-styles.ts"],
    react: ["queue-overview.tsx"],
    effect: ["queue-overview.ts"],
  },
  {
    name: "job-list",
    type: "registry:component",
    group: "jobs",
    title: "Job list",
    description:
      "Jobs by state with a search, in an order that stays as it is while somebody reads.",
    core: ["job-list-styles.ts"],
    react: ["job-list.tsx"],
    effect: ["job-list.ts"],
  },
  {
    name: "job-details",
    type: "registry:component",
    group: "jobs",
    title: "Job details",
    description:
      "One job with every try and the time between them, where a lost worker is not a failure.",
    core: ["job-details-styles.ts"],
    react: ["job-details.tsx"],
    effect: ["job-details.ts"],
  },
  {
    name: "failed-jobs",
    type: "registry:component",
    group: "jobs",
    title: "Failed jobs",
    description:
      "What failed, by its reason, with one button to run a group again and how that went.",
    core: ["failed-jobs-styles.ts"],
    react: ["failed-jobs.tsx"],
    effect: ["failed-jobs.ts"],
  },
  {
    name: "job-schedule",
    type: "registry:component",
    group: "jobs",
    title: "Job schedule",
    description:
      "What runs by the clock with its last 30 runs, and the ones that never started.",
    core: ["job-schedule-styles.ts"],
    react: ["job-schedule.tsx"],
    effect: ["job-schedule.ts"],
  },
  {
    name: "kbd",
    type: "registry:ui",
    group: "basics",
    title: "Kbd",
    description:
      "A key of the keyboard, or keys that are pressed together, named for the reader's own system.",
    core: ["kbd.ts"],
    react: ["kbd.tsx"],
    effect: ["kbd.ts"],
  },
  {
    name: "agent-run-screen",
    type: "registry:block",
    title: "Agent run screen",
    description:
      "The whole screen for one run: its status and connection, pending approvals, the timeline, and the step you select.",
    core: ["screen-styles.ts"],
    react: ["agent-run-screen.tsx"],
  },
  {
    name: "approval-card",
    type: "registry:component",
    title: "Approval card",
    description:
      "A tool call that waits for a person: what it will do, its arguments, its risk, and how long is left to decide.",
    core: ["approval-styles.ts"],
    react: ["approval-card.tsx"],
  },
  {
    name: "tool-call",
    type: "registry:component",
    title: "Tool call",
    description:
      "One tool call in full: arguments while they are still being written, every attempt with its error, the output and the time it took.",
    core: ["tool-call-styles.ts"],
    react: ["tool-call.tsx"],
  },
  {
    name: "run-timeline",
    type: "registry:component",
    title: "Run timeline",
    description:
      "A run on one time axis, with nested tool calls, a bar for each retry, and approval time drawn apart from running time.",
    core: ["timeline.ts", "timeline-styles.ts"],
    react: ["run-timeline.tsx"],
  },
  {
    name: "eval-table",
    type: "registry:component",
    title: "Eval table",
    description:
      "Eval cases by run or model, with pass rates that count finished cases only, and regressions against a baseline.",
    core: ["eval.ts", "eval-styles.ts"],
    react: ["eval-table.tsx"],
  },
  {
    name: "mcp-inspector",
    type: "registry:component",
    title: "MCP inspector",
    description:
      "MCP servers and their tools, with a form made from each tool's JSON Schema to call it and see what comes back.",
    core: ["mcp.ts", "mcp-styles.ts"],
    react: ["mcp-inspector.tsx"],
  },
  {
    name: "agent-run",
    type: "registry:lib",
    title: "Agent run",
    description:
      "Follows one agent run over any transport, and ends in the same state after lost, repeated or reordered events and page refreshes.",
    core: [
      "run-events.ts",
      "run-state.ts",
      "run-controller.ts",
      "approval.ts",
      "tool-view.ts",
    ],
    react: ["use-agent-run.ts"],
  },

  // Kits: a whole screen of the components above, with data to begin with.
  {
    name: "requests-kit",
    type: "registry:block",
    kit: "requests",
    title: "Requests",
    description:
      "See what your API is doing, and find the request that failed.",
    core: [
      "requests-example.ts",
      "request-feed.ts",
      "requests-screen-styles.ts",
    ],
    react: ["requests-screen.tsx"],
    effect: ["requests-screen.ts"],
  },
  {
    name: "logs-kit",
    type: "registry:block",
    kit: "logs",
    title: "Logs",
    description:
      "Search what your services say while they say it, and see when it began.",
    core: ["logs-example.ts", "log-feed.ts", "logs-screen-styles.ts"],
    react: ["logs-screen.tsx"],
    effect: ["logs-screen.ts"],
  },
  {
    name: "api-kit",
    type: "registry:block",
    kit: "api",
    title: "API explorer",
    description: "A reference for your API that people can call from the page.",
    core: ["api-example.ts", "api-screen-styles.ts"],
    react: ["api-screen.tsx"],
    effect: ["api-screen.ts"],
  },
  {
    name: "uptime-kit",
    type: "registry:block",
    kit: "uptime",
    title: "Uptime",
    description:
      "Know whether everything answers, and what happened when it did not.",
    core: ["uptime-example.ts", "uptime-feed.ts", "uptime-screen-styles.ts"],
    react: ["uptime-screen.tsx"],
    effect: ["uptime-screen.ts"],
  },

  {
    name: "jobs-kit",
    type: "registry:block",
    kit: "jobs",
    title: "Jobs",
    description:
      "See which queue is behind and why, and run again what failed.",
    core: ["jobs-example.ts", "jobs-feed.ts", "jobs-screen-styles.ts"],
    react: ["jobs-screen.tsx"],
    effect: ["jobs-screen.ts"],
  },

  // Parts the items above are made of.
  {
    name: "request-data",
    type: "registry:lib",
    title: "Request data",
    description:
      "The shape of a request, a span and a log line, with the functions that filter, count and nest them.",
    core: ["requests.ts", "spans.ts"],
    react: [],
    effect: ["request-schema.ts"],
  },
  {
    name: "log-data",
    type: "registry:lib",
    title: "Log data",
    description:
      "The shape of a log line, with the functions that search, fold and count them.",
    core: ["logs.ts"],
    react: [],
    effect: ["log-schema.ts"],
  },
  {
    name: "uptime-data",
    type: "registry:lib",
    title: "Uptime data",
    description:
      "The shape of a service, its days and its incidents, with the functions that work out uptime from checks.",
    core: ["uptime.ts"],
    react: [],
    effect: ["uptime-schema.ts"],
  },
  {
    name: "job-data",
    type: "registry:lib",
    title: "Job data",
    description:
      "The shape of a job, a queue and a schedule, with the functions that sort, group and describe them.",
    core: ["jobs.ts"],
    react: [],
    effect: ["job-schema.ts"],
  },
  {
    name: "api-data",
    type: "registry:lib",
    title: "API data",
    description:
      "Reads an OpenAPI document into plain data, checks what is typed against it and makes the request.",
    core: [
      "api.ts",
      "api-draft.ts",
      "api-request.ts",
      "api-response.ts",
      "api-styles.ts",
    ],
    react: [],
    effect: ["api-schema.ts"],
  },
  {
    name: "chart-parts",
    type: "registry:lib",
    title: "Chart parts",
    description:
      "Bars over time with a window to choose by pointer, finger or key, and the space under a line.",
    core: ["window.ts", "series.ts", "chart-styles.ts"],
    react: ["window-plot.tsx", "textures.ts"],
    effect: ["window-plot.ts", "window-schema.ts", "textures.ts"],
  },
  {
    name: "long-list",
    type: "registry:lib",
    title: "Long list",
    description:
      "Which rows of a long list are in the page, and holding it still while somebody reads.",
    core: ["long-list.ts"],
    react: [],
    effect: [],
  },
  {
    name: "brick-lib",
    type: "registry:lib",
    title: "Shared helpers",
    description:
      "Durations, partial JSON, the shared clock and the class names that every Brick UI item uses.",
    core: ["format.ts", "partial-json.ts", "tone.ts", "styles.ts", "clock.ts"],
    react: ["use-now.ts"],
    effect: ["now.ts", "icon.ts", "remember.ts", "attach.ts"],
  },
  {
    name: "dither",
    type: "registry:lib",
    title: "Dither",
    description:
      "The textures of the charts and bars as CSS masks, after dithercn.",
    core: ["dither.ts"],
    effect: [],
  },
  {
    name: "button",
    type: "registry:ui",
    title: "Button",
    description: "A button with three looks and four sizes.",
    react: ["button.tsx"],
    effect: ["button.ts"],
  },
  {
    name: "status",
    type: "registry:ui",
    title: "Status",
    description: "A state in words with an icon.",
    react: ["status.tsx"],
  },
  {
    name: "notice",
    type: "registry:ui",
    title: "Notice",
    description: "The empty, failed and loading states.",
    react: ["notice.tsx"],
    effect: ["notice.ts"],
  },
  {
    name: "input",
    type: "registry:ui",
    title: "Input",
    description: "A text input. The React one has a textarea too.",
    react: ["input.tsx"],
    effect: ["input.ts"],
  },
  {
    name: "choice",
    type: "registry:ui",
    title: "Choice",
    description:
      "A segmented control, a checkbox and a select that can have a search.",
    react: ["choice.tsx"],
    effect: ["choice.ts", "select.ts"],
  },
  {
    name: "text-block",
    type: "registry:ui",
    title: "Text block",
    description:
      "Untrusted text and JSON arguments as plain text, with copy, for output of any length.",
    core: ["arguments.ts"],
    react: ["text-block.tsx"],
    effect: ["text-block.ts"],
  },
];

/**
 * The npm packages an item may import. UI SDK is a beta and Effect UI is a
 * preview, whose APIs can change in any release, so they are exact. The install
 * check runs against these.
 */
export const RANGES: Record<Framework, Record<string, string>> = {
  react: {
    "@ui-sdk/core": "0.1.0-beta.26",
    "@ui-sdk/react": "0.1.0-beta.26",
    "lucide-react": "^1.95.0",
  },
  effect: {
    "@ui-sdk/core": "0.1.0-beta.26",
    "@ui-sdk/web": "0.1.0-beta.26",
    effect: "4.2.1",
    lucide: "^1.95.0",
  },
};
/** What an item may import from another registry, by the import and its address. */
export const REGISTRIES: Record<string, string> = {
  "@/lib/dither": "https://dithercn.dev/r/dither-core.json",
};
/** What a package needs beside it. */
export const PEERS: Record<string, string[]> = {
  "@ui-sdk/react": ["@ui-sdk/core"],
  "@ui-sdk/web": ["@ui-sdk/core"],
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

/**
 * What `core/dither.ts` needs, and the code in `core/api-styles.ts`, under the
 * names that dithercn gives them, so a project can have both.
 */
export const NEEDS_DITHER_TOKENS = ["dither", "api-data"];
export const DITHER_TOKENS = {
  cssVars: {
    theme: {
      "color-dither-blue": "var(--dither-color-blue)",
      "color-dither-purple": "var(--dither-color-purple)",
    },
  },
  css: {
    "@layer base": {
      ":root": {
        "--dither-cell": "3px",
        "--dither-color-blue": "oklch(0.56 0.18 248)",
        "--dither-color-purple": "oklch(0.53 0.22 302)",
      },
      ".dark": {
        "--dither-color-blue": "oklch(0.72 0.14 240)",
        "--dither-color-purple": "oklch(0.7 0.18 304)",
      },
    },
  },
};
