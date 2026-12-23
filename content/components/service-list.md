Pass the services in your own order. The ones that are down come first, then the ones nobody can tell about, and then the slow ones. While the pointer or the keyboard is in the list, the order stays as it is.

::only react
Hold the service that is open yourself, with `openId` and `onOpenChange`. `detail` is what to show under it, such as its [response chart](/docs/components/response-chart).
::end
::only effect
Your Model holds the service that is open, as `openId`. Set `canOpen` to let somebody open one, which sends `RequestedOpen`. The slot `detail` is what to show under it, such as its [response chart](/docs/components/response-chart): `slots: { detail: [chart] }`.
::end

## Days and uptime

`uptimeDays` makes the days from your checks. With many of them, let your database add them up for each day in UTC.

```ts
const days = uptimeDays(checks, { now: Date.now(), everyMs: 30_000 });
```

Each check stands until the next one. When that one is too late, the time between them is not counted as up, and not as down. A day that nobody checked is empty.

The uptime is rounded down, so a service that was down for one second never has 100%.

### Keyboard

| Key                    | What it does                                    |
| ---------------------- | ----------------------------------------------- |
| Tab                    | Goes to each service, and then to its days.     |
| Up, Down on a service  | Go to the service above or below.               |
| Enter, Space           | Open the service, or close it.                  |
| Escape                 | Closes the service that is open.                |
| Arrow keys on the days | Go to the day before or after, and read it out. |
| Page Up, Page Down     | Go by a week.                                   |
| Home, End              | Go to the first or the last day.                |

### Screen readers

Each service is a heading with a button that says if it is open. Its days are a slider, and each day says its date and how long the service was down. A finger that moves over the days reads them the same way.
