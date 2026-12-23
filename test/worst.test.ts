import { expect, it } from "vitest";
import { fieldsFromSchema, type McpServer } from "~registry/core/mcp";
import { inputOf } from "~registry/core/tool-view";
import type { ToolCall } from "~registry/core/run-state";
import { WORST } from "../examples/worst";

it("has a value named __proto__ for the browser to show", () => {
  const { call } = WORST["tool-call"]!.awkward as { call: ToolCall };
  expect(
    Object.keys((inputOf(call.status) as { value: object }).value),
  ).toContain("__proto__");
  const { servers } = WORST["mcp-inspector"]!["50 tools"] as {
    servers: McpServer[];
  };
  const fields = fieldsFromSchema(servers[0]!.tools[0]!.inputSchema)!;
  expect(fields.map(({ name }) => name)).toContain("__proto__");
});
