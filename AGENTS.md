# Working in this repository

Brick UI is a shadcn registry of React screens for internal tools. People copy the source, so it has to be readable where it lands. The promise is that a dropped connection, a repeated or missing event, a refresh or a colleague acting at the same moment never leaves a wrong screen.

## Rules that must hold

- **State comes from events.** `reduceRun` is pure and its state is plain JSON. An event that was seen changes nothing. One that skips ahead is held until the gap is filled, and never applied out of order.
- **The server decides.** A screen never shows an outcome that this browser only asked for. A click sends one decision, however often it is pressed.
- **Unfinished is not failed.** Totals count finished work only, and say how much is missing.
- **Core knows no framework.** `registry/core` imports no package and no framework. `scripts/registry.ts` fails when it does. Wording, view logic and class names belong in core.
- **Text from outside is text.** Tool names, arguments, output and descriptions are never HTML. Show them through `revealHidden`, which writes out invisible characters.
- **The server and the first client render agree.** Times and choices that only the browser knows start as null (`useNow`, `useInBrowser`).
- **Nothing jumps.** Streaming, deciding and reconnecting do not move what is around them. Numbers that tick use `tabular-nums` and a fixed place.
- **A colour or a texture is never the only sign**, and colours are shadcn tokens, the two in `STATUS_COLOURS`, and dithercn's blue and purple.
- **A texture has a meaning.** Work that goes well and time spent waiting are dithered, failures are solid. Never behind text. The engine is dithercn's, by its registry address in `REGISTRIES`, and never copied into an item.
- **Items use no shadcn component**, so they never overwrite one. The packages they may use are in `RANGES`.

## How to work

- `bun run dev` starts the site on port 5290. `bun run check` has to pass before a commit.
- [CONTRIBUTING.md](CONTRIBUTING.md) says how to add an item.
- UI SDK is in beta. Read `node_modules/@ui-sdk/react/docs` and the types before you use a part of it.
- Do not edit `src/generated` or the generated files in `public`. Run `bun run generate`.
