::parts requests-kit

## Install it

::install requests-kit

Then put the screen on a page. It is live from the start, on the traffic of a small shop.

::only react

```tsx
import { RequestsScreen } from "@/components/brick/requests-screen";

export default function Page() {
  return <RequestsScreen />;
}
```

::end
::only effect

```ts
import { RequestsScreen } from "@/components/brick/requests-screen";

RequestsScreen(h, { props: {} });
```

::end

## Show your own requests

The example data is in one file, `core/requests-example.ts`. Replace what is in it, and keep the name `requestFeed`. It says what there is now, tells the screen when there is more, and loads one request in full.

::code shared/requests-example.ts core/requests-example.ts

[Build a requests screen](/docs/requests) explains the shape of a request, and how to count in your database when there are too many for the browser.

## The screen

This is the whole file. It is yours to change.

::screen requests-kit
