Pressing the button copies the type at once. Choosing another kind copies it too, so nobody has to press twice.

::only react

```tsx
const order = readSchema(document, { $ref: "#/components/schemas/Order" });
return <CopyType schema={order} defaultKind="zod" />;
```

::end
::only effect

```ts
const order = readSchema(document, { $ref: "#/components/schemas/Order" });
CopyType(h, { props: { schema: order, defaultKind: "zod" } });
```

::end

`defaultKind` is `typescript`, `zod`, `effect` or `typebox`.

For an endpoint, `inputTypes` gives what it takes: its body, and one object with the values of the path, the query and the headers. `outputTypes` gives what it answers when all is well. Both take what `readOperation` reads.

::only react

Hold the kind yourself, with `kind` and `onKindChange`, when more than one button shares it.

::end
::only effect

Hold the kind in your Model, as `kind`, when more than one button shares it. `RequestedKind` says that somebody chose another.

::end

### What it copies

The code is for Zod 4, Effect 4 and TypeBox 1, and has the import it needs. Descriptions and formats are comments. Limits are checked by the libraries, and are comments in TypeScript.

- The name is the one in the document, or comes from the endpoint: `RefundOrderBody`, `RefundOrderParams`, `GetOrderResponse`.
- Where a schema contains itself, or is too large, the type is `unknown` and a comment says why.
- A format, such as `email`, is not checked, because the libraries do not agree on what one is.
- An object that has fields and also takes other names takes anything under those.

### Keyboard

| Key          | What it does                               |
| ------------ | ------------------------------------------ |
| Tab          | Moves from the kind to the button.         |
| Enter, Space | Opens the list, or copies the type.        |
| Up, Down     | Moves through the kinds.                   |
| Enter        | In the list, chooses a kind and copies it. |

### Screen readers

The button says which type it copies, and the result is announced.
