Give the chart one count for each stretch of time. `bucketRequests` makes them from a list of requests, or your database does.

::only react
Hold the window yourself. `onWindowChange` runs while somebody drags, and with null when they go back to all of the time. Without it the chart only shows, and has no controls.
::end
::only effect
Your Model holds the window. Set `canChoose` to let somebody choose one. The chart then sends `RequestedWindow` while they drag, and with null when they go back to all of the time. Without `canChoose` the chart only shows, and has no controls.
::end

Get the time to count from `chartRange`, with that window. It moves on with the time, and holds still while a window is chosen. The chart then says that it is held, and "Back to live" moves on to now.

```ts
const range = chartRange(now, bucketMs, 48, window);
const buckets = bucketRequests(requests, range, bucketMs);
```

A window can also come from somewhere else, such as the address of the page. Make it as wide as the buckets it touches first, so the chart and your list count the same requests in it. The chart then ends with it. A window that is partly outside is cut off at the edge, and the text says so.

```ts
const window = wholeWindow({ from, to }, bucketMs);
```

The scale ends on a round number, so a new request does not move all the bars. A bucket with `missing` is hatched, because nothing recorded is not the same as no requests. [Build a requests screen](/docs/requests) connects the chart to the other components.

::only effect
The slot `actions` takes more controls, which stand after the legend: `TrafficChart(h, { props, slots: { actions: [control] } })`.
::end

On a touch screen, a move to the side chooses a window, and a move up or down scrolls the page. A tap reads out one bucket.

### Keyboard

| Key                | What it does                                                                             |
| ------------------ | ---------------------------------------------------------------------------------------- |
| Tab                | Goes to the start and then to the end of the window. They show when they have the focus. |
| Arrow keys         | Move that edge by one bucket, and read the bucket out.                                   |
| Page Up, Page Down | Move it by an eighth of the chart.                                                       |
| Home, End          | Move it as far as it goes.                                                               |
| Escape             | Clears the window.                                                                       |

### Screen readers

The number and what it covers are text. The two edges are sliders, and each one says its time and the counts beside it. The bars themselves are left out.
