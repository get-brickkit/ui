# Contributing

## Add an item

An item is its source, one entry in the catalog, one example file and a few lines of text. Its page, the sidebar, the gallery, search, the sitemap, `llms.txt` and the Markdown copy are made from those.

1. Write the component in `registry/react/<name>.tsx`. Put logic, wording and class names in `registry/core/`, which imports no framework and no package. Export the props as `export type <Component>Props = { ... }` with a comment on every prop. The props table is made from it.
2. Add an entry to `scripts/catalog.ts` with a name, a title, one sentence and the files. Give it a `group`, or it gets no page. A new group is one line in `GROUPS`. npm packages, other items and the dither engine are read from the imports.
3. Write `examples/<name>.tsx` with `defineExample`: every state, what each one means, what leads to it, and the text it has to show. The first state is the one in the gallery.
4. Write `content/components/<name>.md`: how to use it, then `### Keyboard` and `### Screen readers`. A line `::code file.tsx` shows a file of `content/snippets/`.

Then run `bun run check`. It fails with a sentence when something is missing.

## What the check does

| Command                                     | What it proves                                                                                                   |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `bun run lint`, `format:check`, `typecheck` | The source is clean.                                                                                             |
| `bun run test`                              | The rules in `registry/core` and the parts that need React hold.                                                 |
| `bun run check:install`                     | The shadcn CLI installs every item in a stock project, and it builds with all code the docs show.                |
| `bun run check:items`                       | Every state shows what it says, passes axe, and fits 320 px, in a browser. Also the data in `examples/worst.ts`. |
| `bun run check:site`                        | Every page of the built site.                                                                                    |

`bun scripts/measure.ts --build` times the large cases. It is not part of the check, because the numbers depend on the computer.

## Style

Text is plain and short. Say what a thing does, not how good it is.
