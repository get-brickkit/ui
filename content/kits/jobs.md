::parts jobs-kit

## Install it

::install jobs-kit

Then put the screen on a page. It opens with the queues of a small shop, whose mail server refuses everything right now. After a minute and a half it comes back, and the queue catches up.

::only react

```tsx
import { JobsScreen } from "@/components/brick/jobs-screen";

export default function Page() {
  return <JobsScreen />;
}
```

::end
::only effect

```ts
import { JobsScreen } from "@/components/brick/jobs-screen";

JobsScreen(h, { props: {} });
```

::end

## Show your own jobs

The example data is in one file, `core/jobs-example.ts`. Replace what is in it, and keep the name `jobsFeed`. It says what there is now, tells the screen when there is more, and takes what somebody asks for to your server.

::code shared/jobs-example.ts core/jobs-example.ts

Send the jobs that run, wait for another try, failed or were stopped, the last ones that are done, and the first ones that wait. `counts` has how many there are in all, and `queueCounts` the same for each queue. Put the ones that wait in the order that they run in.

## Your server decides

A press on **Pause**, **Try now** or **Run all again** calls `ask`. The button says "Asked" until `ask` ends, and a second press does nothing. The screen shows a result only once it is in a snapshot.

`ask` ends once `get` has the result. The easiest way is a server that answers with the new snapshot, as above.

Make `ask` throw when your server says no, or when nobody knows what became of it. The screen then says why.

## When the connection is lost

Set `disconnectedAt`. The numbers stay as they were, the heading says how old they are, and the buttons cannot be pressed.

## The screen

This is the whole file. It is yours to change.

::screen jobs-kit
