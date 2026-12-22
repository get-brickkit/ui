# Brick UI

Finished React screens for teams that build internal tools, as a [shadcn](https://ui.shadcn.com) registry. The first group is for running AI agents: approvals, run timelines, tool calls, eval tables and an MCP inspector.

Screens like these break when a connection drops, an event arrives twice, a tool is retried or the page is refreshed in the middle of a call. These end in the right state.

## Install

You need React 19, Tailwind CSS 4 and a `components.json`.

```bash
npx shadcn@latest registry add @brick=https://ui.brickkit.dev/r/{name}.json
npx shadcn@latest add @brick/agent-run-screen
```

The files go to `components/brick/` and are yours to change. They use your shadcn colours, and never replace your own `button` or `input`.

The items are built on [UI SDK](https://ui-sdk.dev), which is in beta, so they ask for one exact version of it.

## Items

| Item               | What it is                                       |
| ------------------ | ------------------------------------------------ |
| `agent-run-screen` | The whole screen for one run                     |
| `approval-card`    | A tool call that waits for a person              |
| `tool-call`        | One tool call in full                            |
| `run-timeline`     | A run on one time axis                           |
| `eval-table`       | Eval cases by run or model                       |
| `mcp-inspector`    | MCP servers, their tools and a form to call them |
| `agent-run`        | The hook and the event rules behind the screens  |

[The docs](https://ui.brickkit.dev/docs/installation) have a live preview of every state of every item, and show how to [connect your own event stream](https://ui.brickkit.dev/docs/event-stream).

## Develop

You need [Bun](https://bun.sh).

```bash
bun install
bun run dev          # the site on http://localhost:5290
bun run check        # everything CI runs
```

`bun run check` uses Chromium. Get it once with `bunx playwright install chromium`.

The build in `dist/client` is static files. Any static host works. `_redirects` holds the one redirect, in the format of Cloudflare and Netlify.

[CONTRIBUTING.md](CONTRIBUTING.md) says how to add an item.

## License

[MIT](LICENSE)
