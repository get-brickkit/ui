# Brick UI

React components for observability, devops and internal tools, as a [shadcn](https://ui.shadcn.com) registry.

## Install

You need React 19, Tailwind CSS 4 and a `components.json`.

```bash
npx shadcn@latest registry add @brick=https://ui.brickkit.dev/r/{name}.json
npx shadcn@latest add @brick/request-log
```

The files go to `components/brick/` and are yours to change. They use your shadcn colours, and never replace your own `button` or `input`.

Six components for looking at an API's requests: a traffic chart, a request log, a filter panel, a trace waterfall, request details and a metric card.

The items are built on [UI SDK](https://ui-sdk.dev), which is in beta, so they ask for one exact version of it.

The textures come from [dithercn](https://dithercn.dev), under the [MIT license](https://github.com/opencoredev/dithercn/blob/main/LICENSE). Items that draw one get its engine from its own registry. A copy for this site is in `src/lib/dither`.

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
