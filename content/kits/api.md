::parts api-kit

## Install it

::install api-kit

Then put the screen on a page. It opens with the API of a small shop, which answers from the page itself.

::only react

```tsx
import { ApiScreen } from "@/components/brick/api-screen";

export default function Page() {
  return <ApiScreen />;
}
```

::end
::only effect

```ts
import { ApiScreen } from "@/components/brick/api-screen";

ApiScreen(h, { props: {} });
```

::end

## Show your own API

The example is in one file, `core/api-example.ts`. Replace what is in it, and keep the two names. `apiDocument` is your OpenAPI 3 document, and `sendRequest` makes the call.

::code shared/api-example.ts core/api-example.ts

A browser only reads the answer of another site when that site allows it. If yours does not, send the request through your own server, which can keep the token too.

To show what an endpoint answers before anybody calls it, add the [schema viewer](/docs/components/schema-viewer).

## Choose what shows first

The code is in ten languages, and types are copied for TypeScript, Zod, Effect Schema or TypeBox. Set the ones that your readers use, and nobody has to choose.

::only react

```tsx
<ApiScreen
  defaultLanguage="typescript"
  defaultTypeKind="zod"
  languages={["typescript", "python", "go", "curl"]}
/>
```

::end
::only effect

```ts
ApiScreen(h, {
  props: {
    defaultLanguage: "typescript",
    defaultTypeKind: "zod",
    languages: ["typescript", "python", "go", "curl"],
  },
});
```

::end

`languages` says which languages there are and in what order. Left out, it is all ten.

## The screen

This is the whole file. It is yours to change.

::screen api-kit
