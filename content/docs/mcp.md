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

Say what the screen is for and where its data comes from. Name the component when you know it. For example: "Add @brick/request-log to the admin page, with the requests from `/admin/requests`."

## Give it the docs

Every page of these docs is also plain Markdown at the same address with `.md` at the end. [llms.txt](https://ui.brickkit.dev/llms.txt) lists them all.
