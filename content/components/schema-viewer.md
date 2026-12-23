`readSchema` reads any schema of an OpenAPI document. The one for an answer is also in `answers` of `readOperation`.

::only react

```tsx
const schema = readSchema(document, { $ref: "#/components/schemas/Order" });
return <SchemaViewer schema={schema} />;
```

::end
::only effect

```ts
const schema = readSchema(document, { $ref: "#/components/schemas/Order" });
SchemaViewer(h, { props: { schema } });
```

::end

The first two levels are open. A schema that contains itself is shown by its name the second time, and a very large one is cut off with a note that says so.

The parts of an `allOf` are shown as one object. For a `oneOf` or an `anyOf` each possibility is a row that opens.

::only react
`actions` takes more controls at the right of the title, such as a [button that copies the type](/docs/components/copy-type).
::end
::only effect
The slot `actions` takes more controls at the right of the title, such as a [button that copies the type](/docs/components/copy-type): `SchemaViewer(h, { props, slots: { actions: [control] } })`.
::end

### Keyboard

| Key          | What it does                      |
| ------------ | --------------------------------- |
| Tab          | Moves through the rows that open. |
| Enter, Space | Opens a row, or closes it.        |

### Screen readers

The rows are a list. A row that opens is a button which says whether it is open.
