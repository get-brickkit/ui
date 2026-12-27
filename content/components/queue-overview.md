Pass the queues in your own order. A queue is late when its oldest job waits for more than 30 seconds, because a long queue that moves fast is fine and a short one that stands still is not. Whether it falls behind or catches up comes from the last bars of its `history`. With nothing in `running`, it says that nobody works on it.

The first 50 are shown, with a button for more, so put the ones that matter most first.

::only react
`onPause` runs with the name of the queue, and with `true` to pause it. Put the name in `asked` until your server has answered.
::end
::only effect
Set `canPause` to add the button, which sends `RequestedPause`. Put the name of the queue in `asked` until your server has answered.
::end

## Without a connection

Set `disabled`, and pass the time of the last numbers as `now`. Otherwise the oldest job gets older on the screen, although nobody knows if it still waits.

### Keyboard

| Key          | What it does                                            |
| ------------ | ------------------------------------------------------- |
| Tab          | Goes to the name of each queue, and then to its button. |
| Enter, Space | Shows only the jobs of the queue, or pauses it.         |

### Screen readers

Each queue is a heading. The bars are one picture that says how many jobs waited at first, at most and now. The name of a queue is in its button, so "Pause receipts" makes sense alone.
