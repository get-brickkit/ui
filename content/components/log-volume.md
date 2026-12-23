Give the chart one count for each level and each stretch of time. `bucketLines` makes them from a list of lines, or your database does.

::only react
Hold the levels that are off and the window yourself. `onHiddenChange` runs when somebody turns a level on or off, and `onWindowChange` while somebody drags, with null when they go back to all of the time.
::end
::only effect
Your Model holds the levels that are off and the window. Set `canHide` to let somebody turn a level on or off, which sends `RequestedHidden`. Set `canChoose` to let somebody choose a window. The chart then sends `RequestedWindow` while they drag, and with null when they go back to all of the time.
::end

Get the time to count from `chartRange`, with that window. It moves on with the time, and holds still while a window is chosen.

```ts
const range = chartRange(now, bucketMs, 60, window);
const buckets = bucketLines(lines, range, bucketMs);
```

A level that is off keeps its number, so you see what you leave out. A bucket with `missing` is hatched, because nothing received is not the same as nothing said.

::only react
`actions` takes more controls, which stand after the levels, such as a choice of services.
::end
::only effect
The slot `actions` takes more controls, which stand after the levels, such as a choice of services: `LogVolume(h, { props, slots: { actions: [control] } })`.
::end

On a touch screen, a move to the side chooses a window, and a move up or down scrolls the page. A tap reads out one bucket.

### Keyboard

| Key                | What it does                                                                                             |
| ------------------ | -------------------------------------------------------------------------------------------------------- |
| Tab                | Goes to each level, and then to the start and the end of the window. They show when they have the focus. |
| Space, Enter       | Turn a level on or off.                                                                                  |
| Arrow keys         | Move that edge of the window by one bucket, and read the bucket out.                                     |
| Page Up, Page Down | Move it by an eighth of the chart.                                                                       |
| Home, End          | Move it as far as it goes.                                                                               |
| Escape             | Clears the window.                                                                                       |

### Screen readers

Each level is a button that is pressed while it is on, with its count. The two edges are sliders, and each one says its time and the counts beside it. The bars themselves are left out.
