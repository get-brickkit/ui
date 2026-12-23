Pass the request as the list has it. Its facts show at once, and `loading` then stands for the logs that follow.

::only effect
Set `canRetry` to offer another try when the logs could not be loaded. The button sends `RequestedRetry`.
::end

Set `gone` when your server has deleted the logs. That is different from a request that logged nothing, and the component says which one it is.

"Copy the request" copies the facts, the error with its stack and the logs as plain text, for a ticket or a chat. The time in it is in UTC.

The first hundred log lines are in the page, with a button for more. Messages, names and stacks are shown as text. Characters that would be invisible are written out.

### Keyboard

| Key            | What it does                                                  |
| -------------- | ------------------------------------------------------------- |
| Tab            | Moves through the copy buttons, the stack trace and its text. |
| Enter or Space | Copies, or opens the stack trace.                             |

### Screen readers

The facts are a list of names and values, and the logs are a list. When something is copied, that is read out.
