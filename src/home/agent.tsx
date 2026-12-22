import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import added from "@/generated/added.json";
import catalog from "@/generated/catalog.json";
import type { RunEventBody } from "~registry/core/run-events";
import { emptyRun, findTool, reduceRun } from "~registry/core/run-state";
import { ApprovalCard } from "~registry/react/approval-card";
import { ToolCallDetail } from "~registry/react/tool-call";

const COMMAND = "npx shadcn@latest add @brick/approval-card";

const callOf = (callId: string, events: RunEventBody[]) =>
  findTool(
    events.reduce(
      (run, body, index) =>
        reduceRun(run, { seq: index + 1, at: index * 200, ...body }),
      emptyRun("agent"),
    ),
    callId,
  )!;

/* What the search tool of the shadcn MCP server answers, in its own words. */
const found = catalog
  .flatMap((group) => group.items)
  .filter((item) => /approval/i.test(item.name + item.description));
const SEARCH = callOf("search", [
  {
    type: "tool.started",
    callId: "search",
    name: "search_items_in_registries",
  },
  {
    type: "tool.input.completed",
    callId: "search",
    input: { registries: ["@brick"], query: "approval" },
  },
  { type: "tool.attempt.started", callId: "search", attempt: 1 },
  {
    type: "tool.attempt.succeeded",
    callId: "search",
    attempt: 1,
    output: found
      .map((item) => `- ${item.name}\n  ${item.description}`)
      .join("\n\n"),
  },
]);
const MIGRATION = callOf("migrate", [
  {
    type: "tool.started",
    callId: "migrate",
    name: "database.migrate",
    title: "Run migration 0042",
  },
  {
    type: "tool.input.completed",
    callId: "migrate",
    input: { database: "orders", file: "0042_add_region.sql" },
  },
  {
    type: "approval.requested",
    callId: "migrate",
    summary: "Adds a column to a table of 2.1 million rows.",
    risk: "medium",
  },
]);

/** The steps a coding agent takes with the shadcn MCP server. */
export function Agent() {
  return (
    <section className="section" aria-labelledby="agent">
      <div className="opening">
        <h2 id="agent">Or have your agent add it</h2>
        <p>
          The shadcn MCP server reads this registry, so a coding agent can
          search it and install from it. The{" "}
          <Link to="/docs/$" params={{ _splat: "mcp" }} className="link">
            guide
          </Link>{" "}
          has the setup. For the agent there is{" "}
          <a href="/llms.txt" className="link">
            llms.txt
          </a>
          , and{" "}
          <a href="/docs/mcp.md" className="link">
            Markdown
          </a>{" "}
          of every page.
        </p>
      </div>
      <ol className="steps">
        <Step title="You ask">
          <p className="request">
            Show an approval card for every pending call of the run on this
            page.
          </p>
        </Step>
        <Step title="It searches the registry">
          <ToolCallDetail call={SEARCH} />
        </Step>
        <Step title="It runs the command">
          <pre tabIndex={0} aria-label="What the command prints">
            <b>{COMMAND}</b>
            {`

✔ Checking registry.
✔ Installing dependencies.
✔ Created ${added.length} files:
${added.map(({ path }) => `  - src/components/${path}`).join("\n")}
✔ Updating src/index.css`}
          </pre>
        </Step>
        <Step title="You have the card">
          <ApprovalCard call={MIGRATION} onDecide={() => {}} />
        </Step>
      </ol>
    </section>
  );
}

function Step({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li>
      <h3 className="caption">{title}</h3>
      <div>{children}</div>
    </li>
  );
}
