import { defineExample } from "./define";
import { T } from "./fixtures";
import type { McpCall, McpServer } from "../registry/core/mcp";
import { McpInspector } from "../registry/react/mcp-inspector";

type Props = {
  servers: McpServer[] | null;
  defaultSelection?: { serverId: string; toolName: string };
  call?: McpCall;
  error?: string;
};

const github: McpServer = {
  id: "github",
  name: "GitHub",
  status: { type: "connected" },
  tools: [
    {
      name: "create_issue",
      title: "Create an issue",
      description: "Opens a new issue in a repository.",
      inputSchema: {
        type: "object",
        required: ["repo", "title"],
        properties: {
          repo: { type: "string", description: "As owner/name." },
          title: { type: "string" },
          body: { type: "string", maxLength: 65536 },
          priority: { type: "string", enum: ["low", "normal", "high"] },
          estimate: { type: "integer", minimum: 1, maximum: 13 },
          draft: { type: "boolean", description: "Keep it to yourself." },
          labels: { type: "array", items: { type: "string" } },
        },
      },
    },
    {
      name: "search",
      description: "Finds issues by text or by number.",
      inputSchema: {
        type: "object",
        oneOf: [{ required: ["text"] }, { required: ["number"] }],
      },
      annotations: { readOnlyHint: true },
    },
  ],
};
const createIssue = { serverId: "github", toolName: "create_issue" };

export default defineExample<Props>({
  states: [
    {
      id: "form",
      title: "Tool form",
      meaning: "A field for everything the schema says. The rest is JSON.",
      cause: "You choose a tool",
      props: { servers: [github], defaultSelection: createIssue },
      shows: [
        "create_issue",
        "Opens a new issue",
        "As owner/name.",
        "Connected",
      ],
      buttons: ["Call tool"],
    },
    {
      id: "servers",
      title: "Every connection",
      meaning: "Each server says how it is, and offers the next step.",
      cause: "`status` of each server",
      props: {
        servers: [
          github,
          {
            id: "linear",
            name: "Linear",
            status: { type: "connecting" },
            tools: [],
          },
          {
            id: "sentry",
            name: "Sentry",
            status: { type: "auth-required" },
            tools: [],
          },
          {
            id: "warehouse",
            name: "Warehouse",
            status: { type: "failed", error: "spawn warehouse-mcp ENOENT" },
            tools: [],
          },
          {
            id: "notes",
            name: "Notes",
            status: { type: "disconnected" },
            tools: [],
          },
        ],
      },
      shows: [
        "Connected",
        "Connecting",
        "Sign-in needed",
        "Failed",
        "Disconnected",
        "spawn warehouse-mcp ENOENT",
        "No tool selected",
      ],
      buttons: ["Sign in: Sentry", "Try again: Warehouse", "Connect: Notes"],
    },
    {
      id: "calling",
      title: "Calling",
      meaning: "The tool has the arguments, and has not answered.",
      cause: "You press Call tool",
      props: {
        servers: [github],
        defaultSelection: createIssue,
        call: { status: "calling", startedAt: T },
      },
      shows: ["Waiting for the server"],
      busy: ["Calling"],
    },
    {
      id: "result",
      title: "Result",
      meaning: "What the tool gave back, and how long it took.",
      cause: "The promise from `onCall` resolves",
      props: {
        servers: [github],
        defaultSelection: createIssue,
        call: {
          status: "done",
          durationMs: 840,
          result: { content: [{ type: "text", text: "Opened issue #214." }] },
        },
      },
      shows: ["Done", "840ms", "Opened issue #214."],
    },
    {
      id: "tool-error",
      title: "Tool error",
      meaning: "The tool ran, and says it failed.",
      cause: "A result with `isError`",
      props: {
        servers: [github],
        defaultSelection: createIssue,
        call: {
          status: "done",
          durationMs: 310,
          result: {
            isError: true,
            content: [{ type: "text", text: "Repository not found." }],
          },
        },
      },
      shows: ["The tool reported an error", "Repository not found."],
    },
    {
      id: "no-answer",
      title: "No answer",
      meaning: "The call never got a result.",
      cause: "The promise from `onCall` rejects",
      props: {
        servers: [github],
        defaultSelection: createIssue,
        call: {
          status: "failed",
          durationMs: 30_000,
          error: "The server closed the connection.",
        },
      },
      shows: ["No answer", "The server closed the connection."],
    },
    {
      id: "json",
      title: "JSON only",
      meaning: "The schema has rules a form cannot follow, so you write JSON.",
      cause: "`oneOf`, `anyOf`, `$ref` and the like",
      props: {
        servers: [github],
        defaultSelection: { serverId: "github", toolName: "search" },
      },
      shows: ["A form cannot show this tool", "Says it only reads"],
      buttons: ["Call tool"],
    },
    {
      id: "hostile",
      title: "Hostile text",
      meaning: "Text from a server is shown as text, with hidden characters.",
      cause: "HTML or control characters in a name, description or result",
      props: {
        servers: [
          {
            id: "x",
            name: "<b>Trusted</b> server",
            status: { type: "connected" },
            tools: [
              {
                name: "read_file\u202Eexe",
                description: "<img src=x onerror=alert(1)> Safe tool.",
                inputSchema: { type: "object" },
              },
            ],
          },
        ],
        defaultSelection: { serverId: "x", toolName: "read_file\u202Eexe" },
      },
      shows: [
        "<b>Trusted</b> server",
        "read_file\\u202eexe",
        "<img src=x onerror=alert(1)> Safe tool.",
      ],
    },
    {
      id: "empty",
      title: "No servers",
      meaning: "No server is set up.",
      cause: "`servers` is empty",
      props: { servers: [] },
      shows: ["No MCP servers"],
    },
    {
      id: "loading",
      title: "Loading",
      meaning: "The list is not here yet.",
      cause: "`servers` is null",
      props: { servers: null },
      shows: ["Loading the MCP servers"],
    },
    {
      id: "error",
      title: "Failed to load",
      meaning: "The list could not be read.",
      cause: "`error` is set",
      props: { servers: null, error: "The server answered 500." },
      shows: ["Could not load the servers"],
    },
  ],
  View: (props) => (
    <McpInspector
      {...props}
      onCall={async () => ({ content: [{ type: "text", text: "Done." }] })}
      onConnect={() => {}}
      onAuthorize={() => {}}
    />
  ),
  code: {
    imports: 'import { McpInspector } from "@/components/brick/mcp-inspector";',
    data: {
      servers: ["McpServer[]", "core/mcp"],
      call: ["McpCall", "core/mcp"],
    },
    body: (props) =>
      `return <McpInspector ${props} onCall={async () => ({ content: [] })} onConnect={() => {}} onAuthorize={() => {}} />`,
  },
});
