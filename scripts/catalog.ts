/** Everything the registry serves. Both catalogs are built from this list. */

export type Framework = "react" | "effect";
export const FRAMEWORKS: readonly Framework[] = ["react", "effect"];

/** The seven that have a page. The rest are installed with them. */
export const PAGES = [
  "agent-run-screen",
  "approval-card",
  "tool-call",
  "run-timeline",
  "eval-table",
  "mcp-inspector",
  "agent-run",
] as const;
export type PageName = (typeof PAGES)[number];

export type CatalogItem = {
  name: string;
  type:
    | "registry:lib"
    | "registry:ui"
    | "registry:component"
    | "registry:block";
  title: string;
  description: string;
  /** Files in registry/core, without `.ts`. The same in both catalogs. */
  core?: string[];
  /** Files in registry/react or registry/effect, with their extension. */
  react: string[];
  effect: string[];
  /** Names of other items. */
  uses?: string[];
  /** npm packages this item's own files import. */
  npm: Record<Framework, Array<keyof typeof RANGES>>;
};

/**
 * UI SDK and Effect UI are previews whose API can change in any release, so
 * they are exact. The install check runs against these.
 */
export const RANGES = {
  "@ui-sdk/core": "0.1.0-beta.26",
  "@ui-sdk/react": "0.1.0-beta.26",
  "@ui-sdk/web": "0.1.0-beta.26",
  effect: "4.2.1",
  lucide: "^1.95.0",
  "lucide-react": "^1.95.0",
} as const;

/** Beside the shadcn tokens, for "done" and "waiting". Also in src/styles/app.css. */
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

const REACT_SDK = ["@ui-sdk/react", "@ui-sdk/core"] as const;
const EFFECT_SDK = ["effect", "@ui-sdk/web", "@ui-sdk/core"] as const;

export const CATALOG: CatalogItem[] = [
  {
    name: "brick-lib",
    type: "registry:lib",
    title: "Shared helpers",
    description:
      "Durations, partial JSON, the shared clock and the class names that every Brick UI item uses.",
    core: ["format", "partial-json", "tone", "styles", "clock"],
    react: ["use-now.ts"],
    effect: [],
    npm: { react: [], effect: ["effect"] },
  },
  {
    name: "button",
    type: "registry:ui",
    title: "Button",
    description: "A button with three looks and four sizes.",
    react: ["button.tsx"],
    effect: [],
    uses: ["brick-lib"],
    npm: { react: [...REACT_SDK], effect: [...EFFECT_SDK] },
  },
  {
    name: "status",
    type: "registry:ui",
    title: "Status",
    description: "A state in words with an icon.",
    react: ["status.tsx"],
    effect: [],
    uses: ["brick-lib"],
    npm: { react: ["lucide-react"], effect: ["effect", "lucide"] },
  },
  {
    name: "notice",
    type: "registry:ui",
    title: "Notice",
    description: "The empty, failed and loading states.",
    react: ["notice.tsx"],
    effect: [],
    uses: ["brick-lib"],
    npm: { react: [], effect: ["effect"] },
  },
  {
    name: "input",
    type: "registry:ui",
    title: "Input",
    description: "A text input and a textarea.",
    react: ["input.tsx"],
    effect: [],
    uses: ["brick-lib"],
    npm: { react: [...REACT_SDK], effect: [...EFFECT_SDK] },
  },
  {
    name: "choice",
    type: "registry:ui",
    title: "Choice",
    description: "A select, a segmented control and a checkbox.",
    react: ["choice.tsx"],
    effect: [],
    uses: ["brick-lib"],
    npm: {
      react: [...REACT_SDK, "lucide-react"],
      effect: [...EFFECT_SDK, "lucide"],
    },
  },
  {
    name: "text-block",
    type: "registry:ui",
    title: "Text block",
    description:
      "Untrusted text and JSON arguments as plain text, with copy, for output of any length.",
    core: ["arguments"],
    react: ["text-block.tsx"],
    effect: [],
    uses: ["brick-lib", "button"],
    npm: { react: ["lucide-react"], effect: ["effect", "lucide"] },
  },
  {
    name: "agent-run",
    type: "registry:lib",
    title: "Agent run",
    description:
      "Follows one agent run over any transport, and ends in the same state after lost, repeated or reordered events and page refreshes.",
    core: [
      "run-events",
      "run-state",
      "run-controller",
      "approval",
      "tool-view",
    ],
    react: ["use-agent-run.ts"],
    effect: [],
    uses: ["brick-lib"],
    npm: { react: [], effect: ["effect"] },
  },
  {
    name: "approval-card",
    type: "registry:component",
    title: "Approval card",
    description:
      "A tool call that waits for a person: what it will do, its arguments, its risk, and how long is left to decide.",
    core: ["approval-styles"],
    react: ["approval-card.tsx"],
    effect: [],
    uses: ["agent-run", "button", "input", "status", "text-block"],
    npm: { react: ["lucide-react"], effect: ["effect", "lucide"] },
  },
  {
    name: "tool-call",
    type: "registry:component",
    title: "Tool call",
    description:
      "One tool call in full: arguments while they are still being written, every attempt with its error, the output and the time it took.",
    core: ["tool-call-styles"],
    react: ["tool-call.tsx"],
    effect: [],
    uses: ["agent-run", "notice", "status", "text-block"],
    npm: {
      react: [...REACT_SDK, "lucide-react"],
      effect: [...EFFECT_SDK, "lucide"],
    },
  },
  {
    name: "run-timeline",
    type: "registry:component",
    title: "Run timeline",
    description:
      "A run on one time axis, with nested tool calls, a bar for each retry, and approval time drawn apart from running time.",
    core: ["timeline", "timeline-styles"],
    react: ["run-timeline.tsx"],
    effect: [],
    uses: ["agent-run", "button", "notice", "status"],
    npm: {
      react: [...REACT_SDK, "lucide-react"],
      effect: [...EFFECT_SDK, "lucide"],
    },
  },
  {
    name: "eval-table",
    type: "registry:component",
    title: "Eval table",
    description:
      "Eval cases by run or model, with pass rates that count finished cases only, and regressions against a baseline.",
    core: ["eval", "eval-styles"],
    react: ["eval-table.tsx"],
    effect: [],
    uses: ["button", "choice", "notice", "status", "text-block"],
    npm: { react: ["lucide-react"], effect: ["effect", "lucide"] },
  },
  {
    name: "mcp-inspector",
    type: "registry:component",
    title: "MCP inspector",
    description:
      "MCP servers and their tools, with a form made from each tool's JSON Schema to call it and see what comes back.",
    core: ["mcp", "mcp-styles"],
    react: ["mcp-inspector.tsx"],
    effect: [],
    uses: ["button", "choice", "input", "notice", "status", "text-block"],
    npm: { react: [], effect: ["effect"] },
  },
  {
    name: "agent-run-screen",
    type: "registry:block",
    title: "Agent run screen",
    description:
      "The whole screen for one run: its status and connection, pending approvals, the timeline, and the step you select.",
    core: ["screen-styles"],
    react: ["agent-run-screen.tsx"],
    effect: [],
    uses: ["approval-card", "run-timeline", "tool-call"],
    npm: { react: [], effect: ["effect"] },
  },
];

export const itemNamed = (name: string): CatalogItem => {
  const item = CATALOG.find((each) => each.name === name);
  if (!item) throw new Error(`There is no item named ${name}.`);
  return item;
};

/** An item and everything it uses, each once, what is used first. */
export function withUses(name: string): CatalogItem[] {
  const seen = new Map<string, CatalogItem>();
  const visit = (each: string) => {
    if (seen.has(each)) return;
    const item = itemNamed(each);
    item.uses?.forEach(visit);
    seen.set(each, item);
  };
  visit(name);
  return [...seen.values()];
}
