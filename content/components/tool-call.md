::code tool-call.tsx tool-calls.tsx

`ToolCall` is a row that opens. `ToolCallDetail` shows the same without a frame and always open, for a pane of your own.

Arguments and output are shown as plain text. Characters that would be invisible, like the ones that turn text around, show as `\u202e`, so a command cannot look like another one.

### Keyboard

| Key            | What it does                                                 |
| -------------- | ------------------------------------------------------------ |
| Tab            | Moves to the row, then to the copy buttons and boxes inside. |
| Enter or Space | Opens and closes the row.                                    |
| Arrow keys     | Scroll a box that has the focus.                             |

### Screen readers

The row is a button that says whether it is open. Its name has the title, the state and the time. A state is always in words. Copying is confirmed out loud.
