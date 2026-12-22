---
title: Use with an agent
description: Let a coding agent search the registry and add items through the shadcn MCP server.
---

The shadcn CLI has an MCP server. It reads the registries in your `components.json`, so a coding agent can list the Brick UI items, read their code and add them. Brick UI has no server of its own for this.

## Set it up

[Add the registry](/docs/installation#add-the-registry) first. Then let the CLI write the settings for your editor or agent.

::shadcn mcp init

It asks which client you use. For one that is not in the list, run this as an MCP server over standard input and output.

```json mcp.json
{
  "mcpServers": {
    "shadcn": {
      "command": "npx",
      "args": ["shadcn@latest", "mcp"]
    }
  }
}
```

Restart the client and ask it which items `@brick` has.

## What to ask for

Say what the screen is for and where its data comes from. These work well because they name the item and the source of the events.

- "Add `@brick/approval-card` and show it for every pending call of the run on this page."
- "Add `@brick/agent-run-screen` to `/runs/$id`. The events come from `/api/runs/:id/events` as server-sent events."
- "Add `@brick/eval-table` and fill it from `results.json`. The baseline is the last run on main."

## Give it the docs

Every page of these docs is also plain Markdown at the same address with `.md` at the end. [llms.txt](https://ui.brickkit.dev/llms.txt) lists them all.
