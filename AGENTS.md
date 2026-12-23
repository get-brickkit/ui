# Working in this repository

Brick UI is a shadcn registry of screens for internal tools, in React and in Effect UI. People copy the source, so it has to be readable where it lands. The promise is that a dropped connection, a repeated or missing event, a refresh or a colleague acting at the same moment never leaves a wrong screen.

## Rules that must hold

- **State comes from events.** `reduceRun` is pure and its state is plain JSON. An event that was seen changes nothing. One that skips ahead is held until the gap is filled, and never applied out of order.
- **The server decides.** A screen never shows an outcome that this browser only asked for. A click sends one decision, however often it is pressed.
- **Unfinished is not failed.** Totals count finished work only, and say how much is missing.
- **Core knows no framework.** `registry/core` imports no package and no framework. `scripts/registry.ts` fails when it does. Wording, view logic and class names belong in core.
- **Text from outside is text.** Tool names, arguments, output and descriptions are never HTML. Show them through `revealHidden`, which writes out invisible characters.
- **The server and the first client render agree.** Times and choices that only the browser knows start as null (`useNow`, `useInBrowser`).
- **Nothing jumps.** Streaming, deciding and reconnecting do not move what is around them. Numbers that tick use `tabular-nums` and a fixed place.
- **A colour or a texture is never the only sign**, and colours are shadcn tokens, the two in `STATUS_COLOURS`, and dithercn's blue and purple.
- **A texture has a meaning.** Work that goes well and time spent waiting are dithered, failures are solid. Never behind text. Inside `data-dither="off"` there is no texture: bars and areas over time have a gradient, and the rest is flat, with `SOLID` or `SOLID_FAINT`. React items use dithercn's engine, by its registry address in `REGISTRIES`, and never copy it. It needs React, so Effect items use `registry/core/dither.ts`, which draws the same.
- **Every item is there twice.** A new item, prop, state or fix goes into `registry/react` and `registry/effect` in the same change. Both have the same name, look and behaviour, and share `registry/core`. `bun run check:items` compares them as pictures. The seven agent items have no page yet, are only in React and are not published. `publishedIn` in `scripts/registry.ts` leaves them out.
- **Items use no shadcn component**, so they never overwrite one. The packages they may use are in `RANGES`.

## How to work

- `bun run dev` starts the site on port 5290. `bun run check` has to pass before a commit.
- [CONTRIBUTING.md](CONTRIBUTING.md) says how to add an item.
- UI SDK is in beta. Read `node_modules/@ui-sdk/react/docs` and the types before you use a part of it.
- Effect UI is a preview, and newer than what you know. Read `node_modules/effect/AGENTS.md` and `node_modules/effect/ai-docs/src/90_ui` before you change an Effect item. Every child of the same kind needs a key of its own.
- Do not edit `src/generated` or the generated files in `public`. Run `bun run generate`.
