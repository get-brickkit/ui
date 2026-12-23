# Contributing

## Add an item

An item is its source in React and in Effect, one entry in the catalog, an example for each and a few lines of text. Its page, the sidebar, the gallery, search, the sitemap, `llms.txt` and the Markdown copy are made from those.

1. Put logic, wording and class names in `registry/core/`, which imports no framework and no package. Both versions use them from there.
2. Write the React component in `registry/react/<name>.tsx`. Export the props as `export type <Component>Props = { ... }`, with a comment on every prop.
3. Write the Effect component in `registry/effect/<name>.ts`, with the same props. Export them as `export const <Component>Props = Schema.Struct({ ... })`, and its events as `export const <Component>Events = UiSchema.TaggedEnum({ ... })`, with a comment on every field. A callback of the React version is an event here, and a callback that adds a button is an event and a prop such as `canRetry`.
4. Add an entry to `scripts/catalog.ts` with a name, a title, one sentence and the files for `core`, `react` and `effect`. Give it a `group`, or it gets no page and is not published, unless an item with a page needs it. A new group is one line in `GROUPS`. npm packages, other items and the dither engine are read from the imports.
5. Write `examples/<name>.tsx` with `defineExample`: every state, what each one means, what leads to it, and the text it has to show. The first state is the one in the gallery.
6. Write `examples/effect/<name>.ts` with `defineEffectExample`. It draws the same states, so it only says how to mount the component and what its code looks like.
7. Write `content/components/<name>.md`: how to use it, then `### Keyboard` and `### Screen readers`. Text between `::only effect` (or `::only react`) and `::end` is for that version alone. A line `::code file.tsx` shows a file of `content/snippets/`.
8. Add what people do with it to `scripts/scenarios.ts`. Every scenario runs on both versions.

## Add a kit

A kit is one screen made of items that are there already. It is an entry in the catalog with a `kit`, which is the last part of its address, and the type `registry:block`.

1. Write the screen in `registry/react/<name>.tsx` and `registry/effect/<name>.ts`. It fits its own box with container queries, because the Kits page shows it smaller.
2. Put the example data in one file in `registry/core/`, which people replace with their own.
3. Write `examples/<kit>-kit.tsx`, `examples/effect/<kit>-kit.ts` and `content/kits/<kit>.md`, and add the screen to `src/routes/kits/$name.tsx`.

## Check it

Run `bun run check`. It fails with a sentence when something is missing.

## What the check does

| Command                                     | What it proves                                                                                                                                                                                                  |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bun run lint`, `format:check`, `typecheck` | The source is clean.                                                                                                                                                                                            |
| `bun run test`                              | The rules in `registry/core` and the parts that need React hold.                                                                                                                                                |
| `bun run check:install`                     | The shadcn CLI installs both catalogs in a stock React and a stock Effect project, and each builds with all code the docs show. Also the update command, and a project from an older shadcn without a terminal. |
| `bun run check:items`                       | Every state shows what it says, passes axe, and fits 320 px, in a browser. Also the data in `examples/worst.ts` and the scenarios. Both versions are the same picture.                                          |
| `bun run check:site`                        | Every page of the built site, for both versions.                                                                                                                                                                |

`bun scripts/measure.ts --build` times the large cases. It is not part of the check, because the numbers depend on the computer.

## Style

Text is plain and short. Say what a thing does, not how good it is.
