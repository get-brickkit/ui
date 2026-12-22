::code run-timeline.tsx timeline.tsx

A row is selected with a click, a tap or Enter. The selected row shows its whole title. Its value is `tool:<callId>`, `message:<messageId>` or `attempt:<number>:<callId>`, and `itemOfRow` in `brick/core/timeline.ts` finds what it stands for.

It is built on the Waterfall of UI SDK, which has the keyboard handling and the tree. The bars are drawn here, because one bar holds several kinds of time.

### Keyboard

The timeline is one stop for Tab.

| Key            | What it does                                               |
| -------------- | ---------------------------------------------------------- |
| Up and Down    | Move between rows.                                         |
| Right          | Opens a row, then moves into its cells.                    |
| Left           | Moves back to the row, closes it, then goes to its parent. |
| Home and End   | Go to the first and the last row.                          |
| Enter or Space | Selects the row.                                           |
| Letters        | Go to the next row that starts with them.                  |

### Screen readers

It is a tree grid. Each bar is a cell that says the state, when the step started, how long it took, and how much of that was spent waiting for approval or for a retry. The axis and the legend are hidden, because the cells say the same.
