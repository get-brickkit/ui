A run that never started leaves no error anywhere. Compare when it was due with what ran, and give it the state `missed`. It is an empty box, and the button offers to make up for it. After seven more runs it is old news, and only the box stays.

A run that is due for more than a minute and did not start says how late it is. Then what starts your schedule may be gone.

| State     | What it looks like |
| --------- | ------------------ |
| `done`    | A texture          |
| `failed`  | Solid              |
| `missed`  | An empty box       |
| `skipped` | A low line         |
| `running` | A thin texture     |

::only react
`onRun` runs with the id, and with the time of the missed run or null. Put the id in `asked` until your server has answered.
::end
::only effect
Set `canRun` to add the button, which sends `RequestedRun` with the id, and with the time of the missed run or null. Put the id in `asked` until your server has answered.
::end

The last 30 runs are shown. Their times are in the time zone of the reader, so say in `every` which one you mean: `Every day at 02:00 UTC`.

### Keyboard

| Key                    | What it does                                     |
| ---------------------- | ------------------------------------------------ |
| Tab                    | Goes to the runs of each job, and to its button. |
| Arrow keys on the runs | Go to the run before or after, and read it out.  |
| Page Up, Page Down     | Go by five runs.                                 |
| Home, End              | Go to the first or the last run.                 |

### Screen readers

The runs are a slider, and each says when it was due and how it went. A finger that moves over the runs reads them the same way.
