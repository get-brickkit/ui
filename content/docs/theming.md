---
title: Theming
description: The colours, radius and fonts the items take from your project, and the two colours they add.
---

The items have no theme of their own. They use the variables that every shadcn project has, through Tailwind's class names, so they look like the rest of your app in light and in dark.

## Tokens they use

| Token                            | Used for                                |
| -------------------------------- | --------------------------------------- |
| `background`, `card`, `popover`  | Panels, inputs and lists that open      |
| `foreground`, `muted-foreground` | Text, and running time in the timeline  |
| `border`, `input`                | Lines and the outline of fields         |
| `muted`, `accent`                | Code, hover, press and the selected row |
| `primary`                        | The main button and checked boxes       |
| `destructive`                    | Failures, denials and high risk         |
| `ring`                           | The outline of what has the focus       |
| `radius`                         | Corners                                 |

Each colour that carries text is used with its `-foreground` partner. Code uses your `font-mono`.

## Status colours

shadcn has a colour for failure and none for success or for waiting. The items add those two. The CLI writes them to your stylesheet with the first item.

::code status-colours.css index.css

Both are used for text, so keep them readable on `background` and `card`. A contrast of 4.5 to 1 is the least to aim for.

A colour is never the only sign of a state. Each state has its own icon and its name in words.

## Size and spacing

`AgentRunScreen` keeps one height when it is wide, and its two sides scroll by themselves. Set the height where you use it.

::code screen-height.tsx

For anything else, change the classes. They are in the `-styles.ts` files in `brick/core/`, apart from the markup.

## Motion

Rows fade in when they arrive, and the bar of a running step grows. Nothing moves for people who ask their system for less motion.
