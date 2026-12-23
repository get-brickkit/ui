---
title: Theming
description: The colours, radius and fonts the items take from your project, and the two colours they add.
---

The items have no theme of their own. They use the variables that every shadcn project has, through Tailwind's class names, so they look like the rest of your app in light and in dark.

## Tokens they use

| Token                            | Used for                                                                 |
| -------------------------------- | ------------------------------------------------------------------------ |
| `background`, `card`, `popover`  | Panels, inputs and lists that open                                       |
| `foreground`, `muted-foreground` | Text                                                                     |
| `border`, `input`                | Lines and the outline of fields                                          |
| `muted`, `accent`                | Code, hover, press and the selected row                                  |
| `primary`                        | The main button, checked boxes, the chosen row and the window in a chart |
| `destructive`                    | Failures and what cannot be undone                                       |
| `ring`                           | The outline of what has the focus                                        |
| `radius`                         | Corners                                                                  |

Each colour that carries text is used with its `-foreground` partner. Code uses your `font-mono`.

## Status colours

shadcn has a colour for failure and none for success or for waiting. The items add those two. The CLI writes them to your stylesheet with the first item.

::code status-colours.css index.css

Both are used for text, so keep them readable on `background` and `card`. A contrast of 4.5 to 1 is the least to aim for.

A colour is never the only sign of a state. Each state has its own icon and its name in words.

## Textures

Some items use a texture with a meaning: what works is a texture, and what failed is solid. It is drawn in the colours above.

::only react
[dithercn](https://dithercn.dev) draws it, and its variables are in your stylesheet too. The items use these.
::end
::only effect
The CLI writes the variables for it to your stylesheet. They have the names that [dithercn](https://dithercn.dev) uses.

::code effect/textures.css index.css
::end

| Variable                                       | Used for                                     |
| ---------------------------------------------- | -------------------------------------------- |
| `--dither-cell`                                | The size of one dot, which is 3 pixels       |
| `--dither-color-blue`, `--dither-color-purple` | Database spans and outgoing calls in a trace |

A texture is never behind text, and never the only sign of a state.

### Without textures

For smooth charts, put `data-dither="off"` on the page. It works on any element, so it can also be around one chart.

```html
<html data-dither="off"></html>
```

Bars and areas over time then have a gradient, and the rest is one flat colour. Time spent waiting is a fainter one.

## Size and spacing

Change the classes. They are in the `-styles.ts` files in `brick/core/`, apart from the markup.

## Motion

Movement shows that something changed. Nothing moves for people who ask their system for less motion.
