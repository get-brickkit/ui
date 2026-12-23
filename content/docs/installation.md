---
title: Installation
description: Add Brick UI items to a React project with the shadcn CLI.
---

Brick UI is a registry of source files. The shadcn CLI copies an item into your project, and from then on the code is yours to change. There is no Brick UI package to install or update.

The items take their colours from the shadcn tokens in your stylesheet. They do not use shadcn's own `button` or `input`, so they never replace yours.

## Set up a project

You need React 19, Tailwind CSS 4 and a `components.json`. The shadcn CLI makes a project with all three, or adds what is missing to the one you have.

::shadcn init

## Add the registry

Tell the CLI where the items are. This adds an entry to `registries` in `components.json`.

::shadcn registry add @brick=https://ui.brickkit.dev/r/{name}.json

## Add a component

Put the name of the component after `@brick/`.

::shadcn add @brick/request-log

The files go to `brick/` in your components folder. Code that has nothing to do with React is in `brick/core/`.

## Add it to an existing project

An item adds files under `brick/`, its npm packages, and two colours to your stylesheet. [Theming](/docs/theming) says what the colours are for.

Four items draw a texture: the traffic chart, the filter panel, the trace waterfall and the metric card. The texture comes from [dithercn](https://dithercn.dev), a dither engine under the [MIT license](https://github.com/opencoredev/dithercn/blob/main/LICENSE). The CLI gets it from its own registry, and adds `dither/` to your `lib` folder and variables that start with `--dither-` to your stylesheet.

dithercn needs the `cn` function of shadcn, in `lib/utils.ts`. If you have changed that file, the CLI asks whether to replace it. Answer no, which is also the default. Without a terminal to ask in, the CLI stops there and adds nothing.

The items are built on [UI SDK](https://ui-sdk.dev), which is in beta. A new version of it can change its API, so the items ask for one exact version. If your project already uses another version, keep one of the two.

If your project has a content security policy, read what [UI SDK needs from it](https://ui-sdk.dev/docs/react/styling-and-animation#content-security-policy).

## Update an item

Your copy does not update by itself. Ask the CLI what changed since you copied it, and take the parts you want.

::shadcn add @brick/request-log --diff

To take the new version as it is, run the command with `--overwrite`. That drops the changes you made to those files, and to `lib/utils.ts` if the item uses dithercn.
