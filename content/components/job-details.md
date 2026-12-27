Every try is a row with its place on one line of time, and so is the wait between two tries. That shows at a glance if a job was slow, or only waited.

## A lost worker is not a failure

When a worker stops answering, nobody knows how far the job came. Give that try `lost`, and the job the state `stalled`. It says "It may have finished", and that a job that was taken over ran twice. Set `nextAt` to when another worker takes it over.

::only react
`onAction` runs with `stop`, `now` or `again`. Which of them there are follows from the state. Set `asked` to the action until your server has answered.
::end
::only effect
Set `canAct` to add the buttons, which send `RequestedAction` with `stop`, `now` or `again`. Which of them there are follows from the state. Set `asked` to the action until your server has answered.
::end

A job with many tries shows the last ten, with a button for the ones before.

### Keyboard

| Key          | What it does         |
| ------------ | -------------------- |
| Tab          | Goes to the buttons. |
| Enter, Space | Presses the button.  |

### Screen readers

The tries are a list, and each says how it went, why, and how long it took. The bars are hidden, because the words say the same.
