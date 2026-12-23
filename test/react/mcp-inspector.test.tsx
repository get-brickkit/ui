import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { McpServer } from "~registry/core/mcp";
import { McpInspector } from "~registry/react/mcp-inspector";

afterEach(cleanup);

const servers: McpServer[] = [
  {
    id: "s",
    name: "Shop",
    status: { type: "connected" },
    tools: [
      {
        name: "search",
        inputSchema: {
          type: "object",
          properties: { sort: { enum: ["price", "name"] } },
        },
      },
    ],
  },
];

it("shows that a value is left out", async () => {
  const onCall = vi.fn(async () => ({ content: [] }));
  render(
    <McpInspector
      servers={servers}
      onCall={onCall}
      defaultSelection={{ serverId: "s", toolName: "search" }}
    />,
  );
  const box = screen.getByRole("combobox");
  expect(box.textContent).toContain("Choose one");
  fireEvent.click(box);
  fireEvent.click(await screen.findByRole("option", { name: "Leave out" }));
  expect(box.textContent).toContain("Leave out");
  fireEvent.click(screen.getByRole("button", { name: "Call tool" }));
  await act(async () => {});
  expect(onCall).toHaveBeenCalledWith({
    serverId: "s",
    toolName: "search",
    args: {},
  });
});
