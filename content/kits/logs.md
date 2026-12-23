::parts logs-kit

## Install it

::install logs-kit

Then put the screen on a page. It is live from the start, on the lines of a small shop.

::only react

```tsx
import { LogsScreen } from "@/components/brick/logs-screen";

export default function Page() {
  return <LogsScreen traceUrl="/traces/{trace}" />;
}
```

::end
::only effect

```ts
import { LogsScreen } from "@/components/brick/logs-screen";

LogsScreen(h, { props: { traceUrl: "/traces/{trace}" } });
```

::end

`traceUrl` is where a trace opens in your app. Leave it out when you have no page for that.

## Show your own lines

The example data is in one file, `core/logs-example.ts`. Replace what is in it, and keep the name `logFeed`. It says what there is now, and tells the screen when there is more.

::code shared/logs-example.ts core/logs-example.ts

A line needs an `id`, so one that arrives twice is shown once. Put what you want to search for in `fields`. The field `trace` connects the lines of one request.

## Search

Type words, `"a phrase"`, or a field and how its value starts: `level:error`, `service:payments`, `order:ord_58232`. A line has to match all of them. Pressing a value in an open line searches for it.

| Key        | What it does                                        |
| ---------- | --------------------------------------------------- |
| `/`        | Goes to the search.                                 |
| Down arrow | Goes from the search into the lines.                |
| Escape     | Closes the line that is open, or clears the search. |

## The screen

This is the whole file. It is yours to change.

::screen logs-kit
