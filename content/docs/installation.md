---
title: Installation
description: Add Brick UI components to a React or an Effect project with the shadcn CLI.
---

Brick UI is a registry of source files. The shadcn CLI copies an item into your project, and from then on the code is yours to change. There is no Brick UI package to install or update.

Every component has a React version and an Effect version. They look and behave the same, and share the files in `brick/core/`. The tabs under the title of a page change the docs between the two.

The items take their colours from the shadcn tokens in your stylesheet. They do not use shadcn's own `button` or `input`, so they never replace yours.

## Set up a project

::only react
You need React 19, Tailwind CSS 4 and a `components.json`. The shadcn CLI makes a project with all three, or adds what is missing to the one you have.

::shadcn init
::end
::only effect
You need an [Effect UI](https://effect.website) project with Tailwind CSS 4, and a `components.json` for the shadcn CLI.

Effect UI is a preview inside the `effect` package, and any release can change its API. The items are made for `effect` 4.2.1 and ask for exactly that version.

In `tsconfig.json`, turn on `strict` and `exactOptionalPropertyTypes`, which Effect UI requires. Let `@/` stand for your `src` folder, there and in your bundler.

Write `components.json` yourself. `shadcn init` also works, but it adds React packages and a React button that you do not need.

::code effect/components.json

`tsx` says that you use TypeScript. The items have no JSX.

Give your stylesheet the colours of shadcn, or your own under the same names.

::code effect/index.css src/index.css
::end

## Add the registry

Tell the CLI where the items are. This adds an entry to `registries` in `components.json`.

::only react
::shadcn registry add @brick=https://ui.brickkit.dev/r/{name}.json
::end
::only effect
::shadcn registry add @brick-effect=https://ui.brickkit.dev/r/effect/{name}.json
::end

## Add a component

::only react
Put the name of the component after `@brick/`.

::shadcn add @brick/request-log

The files go to `brick/` in your components folder. Code that has nothing to do with React is in `brick/core/`.
::end
::only effect
Put the name of the component after `@brick-effect/`. The names are the same as for React.

::shadcn add @brick-effect/request-log

The files go to `brick/` in your components folder. Code that has nothing to do with Effect is in `brick/core/`. The components need no Layer.
::end

## Add it to an existing project

An item adds files under `brick/`, its npm packages, and two colours to your stylesheet. [Theming](/docs/theming) says what the colours are for.

::only react
Four items draw a texture: the traffic chart, the filter panel, the trace waterfall and the metric card. The texture comes from [dithercn](https://dithercn.dev), a dither engine under the [MIT license](https://github.com/opencoredev/dithercn/blob/main/LICENSE). The CLI gets it from its own registry, and adds `dither/` to your `lib` folder and variables that start with `--dither-` to your stylesheet.

dithercn needs the `cn` function of shadcn, in `lib/utils.ts`. The CLI asks whether to replace that file when it is not the one that shadcn writes today. That is so when you have changed it, and also in a project from an older shadcn. Answer no, which is also the default.

### Without a terminal

In CI, or when a coding agent runs the command, the CLI cannot ask about `lib/utils.ts`. It then adds the npm packages and no component, and still ends as if it had worked, also with `--yes`. Give it the answer in the command.

```bash
yes n | npx shadcn@latest add @brick/traffic-chart --yes
```

::end
::only effect
Four items draw a texture: the traffic chart, the filter panel, the trace waterfall and the metric card. The idea and the dots come from [dithercn](https://dithercn.dev), which is under the [MIT license](https://github.com/opencoredev/dithercn/blob/main/LICENSE). Its own engine needs React, so `brick/core/dither.ts` draws the few that the items use. The CLI also adds three variables that start with `--dither-` to your stylesheet.
::end

The items are built on [UI SDK](https://ui-sdk.dev), which is in beta. A new version of it can change its API, so the items ask for one exact version. If your project already uses another version, keep one of the two.

If your project has a content security policy, read what [UI SDK needs from it](https://ui-sdk.dev/docs/react/styling-and-animation#content-security-policy).

## Update an item

Your copy does not update by itself. Ask the CLI what is different in the current version, one file at a time, and take the parts you want.

::only react
::shadcn add @brick/request-log --diff brick/request-log.tsx

Without the name of a file, `--diff` shows the first five files of the item, and the component is not one of them. To see which files are different, run the command with `--dry-run` in place of `--diff`.

To take the new version as it is, run the command with `--overwrite`. That drops the changes you made to those files, and to `lib/utils.ts` if the item uses dithercn.
::end
::only effect
::shadcn add @brick-effect/request-log --diff brick/request-log.ts

Without the name of a file, `--diff` shows the first five files of the item, and the component is not one of them. To see which files are different, run the command with `--dry-run` in place of `--diff`.

To take the new version as it is, run the command with `--overwrite`. That drops the changes you made to those files.
::end
