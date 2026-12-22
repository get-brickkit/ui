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

## Add your first item

::shadcn add @brick/approval-card

The files go to `brick/` in your components folder. Code that has nothing to do with React is in `brick/core/`.

::code first-item.tsx approve-deploy.tsx

Press Approve twice. The card sends one decision, and offers to send it again if the request fails.

The card stays pending after you approve it. That is on purpose. It shows what the run says, and nothing here sends the event that settles it. [Connect your event stream](/docs/event-stream) to see it change.

## Add it to an existing project

An item adds files under `brick/`, its npm packages, and two colours to your stylesheet. It changes nothing else. [Theming](/docs/theming) says what the colours are for.

The items are built on [UI SDK](https://ui-sdk.dev), which is in beta. A new version of it can change its API, so the items ask for one exact version. If your project already uses another version, keep one of the two.

If your project has a content security policy, read what [UI SDK needs from it](https://ui-sdk.dev/docs/react/styling-and-animation#content-security-policy).

## Update an item

Your copy does not update by itself. Ask the CLI what changed since you copied it, and take the parts you want.

::shadcn add @brick/approval-card --diff

To take the new version as it is, run the command with `--overwrite`. That drops the changes you made to those files.
