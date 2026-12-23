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

::only react
Restart the client and ask it which items `@brick` has.
::end
::only effect
Restart the client and ask it which items `@brick-effect` has.
::end

## What to ask for

::only react
Say what the screen is for and where its data comes from. Name the component when you know it. For example: "Add @brick/request-log to the admin page, with the requests from `/admin/requests`."

An agent has no terminal in which the CLI could ask it something. [Without a terminal](/docs/installation#without-a-terminal) says what to do then.
::end
::only effect
Say what the screen is for and where its data comes from. Name the component when you know it. For example: "Add @brick-effect/request-log to the admin page, with the requests from `/admin/requests`."

Effect UI is newer than most of what an agent has learned. Tell it to read the guides that come with the package, from `node_modules/effect/AGENTS.md`, before it writes a component.
::end

## Give it the docs

::only react
Every page of these docs is also plain Markdown at the same address with `.md` at the end. For the Effect version of a page, the end is `.effect.md`.
::end
::only effect
Every page of these docs is also plain Markdown. For the Effect version of a page, the end of the address is `.effect.md`. For the React version, it is `.md`.
::end

[llms.txt](https://ui.brickkit.dev/llms.txt) lists them all.
