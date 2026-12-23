# Brick UI

Components for observability, devops and internal tools, as a [shadcn](https://ui.shadcn.com) registry. Every component has a React version and an Effect version, which look and behave the same.

## Install

For React, you need React 19, Tailwind CSS 4 and a `components.json`.

```bash
npx shadcn@latest registry add @brick=https://ui.brickkit.dev/r/{name}.json
npx shadcn@latest add @brick/request-log
```

For [Effect UI](https://effect.website), use the other catalog. The names are the same. The [installation guide](https://ui.brickkit.dev/docs/installation?framework=effect) has the `components.json` that it needs.

```bash
npx shadcn@latest registry add @brick-effect=https://ui.brickkit.dev/r/effect/{name}.json
npx shadcn@latest add @brick-effect/request-log
```

The files go to `components/brick/` and are yours to change. They use your shadcn colours, and never replace your own `button` or `input`.

Six components for looking at an API's requests: a traffic chart, a request log, a filter panel, a trace waterfall, request details and a metric card. Six for an API explorer: an endpoint list, a request form, code samples, a response viewer, a schema viewer and a button that copies a type. Two [kits](https://ui.brickkit.dev/kits) put them together as whole screens.

The items are built on [UI SDK](https://ui-sdk.dev), which is in beta, so they ask for one exact version of it. The Effect items also ask for one exact version of `effect`, because Effect UI is a preview.

The textures come from [dithercn](https://dithercn.dev), under the [MIT license](https://github.com/opencoredev/dithercn/blob/main/LICENSE). React items that draw one get its engine from its own registry. A copy for this site is in `src/lib/dither`. That engine needs React, so the Effect items draw their few textures with `registry/core/dither.ts`.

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
