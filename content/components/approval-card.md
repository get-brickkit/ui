::code approval-card.tsx approvals.tsx

`call` comes from the run. The card reads the outcome from it and from nothing else, so it cannot say "Approved" before your server does. Pass a function to `onDecide` that sends the answer.

### Keyboard

| Key            | What it does                                              |
| -------------- | --------------------------------------------------------- |
| Tab            | Moves from the arguments to the reason, Deny and Approve. |
| Enter or Space | Presses the button that has the focus.                    |
| Arrow keys     | Scroll the arguments when they do not fit.                |

### Screen readers

The card is a region with the title of the call as its name. While an answer is on its way, both buttons keep their place in the tab order and are marked as unavailable. An answer that could not be sent is read out at once. The countdown is not read out as it runs.
