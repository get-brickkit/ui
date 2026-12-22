import type { McpResult, McpServer } from "@/components/brick/core/mcp";
import { McpInspector } from "@/components/brick/mcp-inspector";

async function post(path: string, body: unknown = {}) {
  const response = await fetch(path, {
    method: "POST",
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`The server answered ${response.status}.`);
  return response;
}

export function Inspector({ servers }: { servers: McpServer[] | null }) {
  return (
    <McpInspector
      servers={servers}
      onConnect={(id) => void post(`/api/mcp/${id}/connect`)}
      onCall={async ({ serverId, toolName, args }) => {
        const response = await post(`/api/mcp/${serverId}/call`, {
          name: toolName,
          arguments: args,
        });
        return (await response.json()) as McpResult;
      }}
    />
  );
}
