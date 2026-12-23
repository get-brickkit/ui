Pass the spans of one request, in any order and also while they still arrive. Give the component the id of the request as its `key`, so another request starts with nothing open.

A bar is solid where the span works itself. It is a texture where it waits for spans that it started. A failed span is red and has a mark beside its name.

A span that comes twice counts once, with its last version. A span whose parent is not there stands on the first level with a mark, and moves to its place when the parent arrives. The first span of a circle, whose parent is below it, says that. A running span ends at the current time and grows with it.

::only effect
The component holds which spans are open. `defaultSpanId` only says which one starts open.
::end

The first two hundred spans are in the page, and as many as it takes to show the one that starts open, with a button for more. More than a hundred levels down, spans stand side by side.

Set `kind` to what a span does: `http`, `action`, `db`, `fetch` or `job`. The colours are in `core/waterfall-styles.ts`.

### Keyboard

| Key          | What it does                                                           |
| ------------ | ---------------------------------------------------------------------- |
| Tab          | Goes to the spans as a whole, and then into the details that are open. |
| Up, Down     | Move between the spans.                                                |
| Right        | Opens the spans below, or moves to the bar.                            |
| Left         | Moves back, then closes the spans below, then goes to the parent.      |
| Enter, Space | Opens the details of a span, or closes them.                           |
| Escape       | Closes the details.                                                    |
| Letters      | Go to the next span that starts with them.                             |

### Screen readers

It is a tree grid. A row says its level and whether it is open. A bar says what kind of span it is, when it starts, how long it takes, and whether it failed.
