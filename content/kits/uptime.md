::parts uptime-kit

## Install it

::install uptime-kit

Then put the screen on a page. It opens with the services of a small shop, whose payments do not answer right now.

::only react

```tsx
import { UptimeScreen } from "@/components/brick/uptime-screen";

export default function Page() {
  return <UptimeScreen />;
}
```

::end
::only effect

```ts
import { UptimeScreen } from "@/components/brick/uptime-screen";

UptimeScreen(h, { props: {} });
```

::end

## Show your own services

The example data is in one file, `core/uptime-example.ts`. Replace what is in it, and keep the name `uptimeFeed`. It says what there is now, and tells the screen when there is more.

::code shared/uptime-example.ts core/uptime-example.ts

Your server makes the checks and adds them up for each day. `uptimeDays` and `responsePoints` in `core/uptime.ts` do that from a list of checks, and run on a server as well.

## When the checks stop

The screen compares `checkedAt` with the clock. When three checks in a row are missing, it says "We cannot tell right now", and never "Everything is up" from an hour ago.

## The screen

This is the whole file. It is yours to change.

::screen uptime-kit
