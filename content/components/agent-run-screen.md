::code agent-run-screen.tsx run-page.tsx

A pending approval sits beside the timeline. On a phone it sticks to the bottom of the window. When it is settled, a line with who and when takes its place, and the rest of the screen does not move.

The screen follows the newest step until you select another one. Without a hook it works too: give it a finished `run` and nothing else, and it is a record of what happened.

### Keyboard

| Key               | What it does                                                           |
| ----------------- | ---------------------------------------------------------------------- |
| Tab               | Moves from the timeline to the approvals and the step.                 |
| Arrow keys, Enter | Work as in the [Run timeline](/docs/components/run-timeline#keyboard). |

When the approval that has the focus is settled, the focus goes to the step beside it.

### Screen readers

Changes are read out politely: a tool that starts, fails or finishes, a call that needs approval, a lost and a restored connection, and the end of the run. Text as it streams in, arguments and countdowns are not.
