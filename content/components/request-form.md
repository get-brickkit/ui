::only react
`readOperation` reads one endpoint from an OpenAPI document. You hold the draft, which is what somebody has typed so far, and `startDraft` makes the first one.

```tsx
const operation = readOperation(document, "POST /orders");
const [draft, setDraft] = useState(() => startDraft(operation));
```

::end
::only effect
`readOperation` reads one endpoint from an OpenAPI document. Your Model holds the draft, which is what somebody has typed so far, and `startDraft` makes the first one. `RequestedDraft` carries the new one on every change.

`api-schema.ts` has the Schemas for your own props and Model.
::end

The form never sends anything. When all values are fine it gives you the call. `buildRequest` turns that into an address, headers and a body for `fetch`. Add your token there.

```ts
const { method, url, headers, body } = buildRequest(operation, call);
await fetch(url, { method, headers: { ...headers, Authorization }, body });
```

A field that is not required can stay empty, and is then left out of the request. Something that no field can express, such as one of several shapes, is written as JSON.

The form checks types, limits and lengths. It shows a `pattern` but does not run it, because an expression from a document can take forever. Your server has the last word.

A `$ref` is followed inside the document. An address outside of it is never loaded.

::only react
`actions` takes more controls at the right of the method and the path, such as a [button that copies the type](/docs/components/copy-type).
::end
::only effect
The slot `actions` takes more controls at the right of the method and the path, such as a [button that copies the type](/docs/components/copy-type): `RequestForm(h, { props, slots: { actions: [control] } })`.
::end

### Mark a field everywhere

::only react
`marked` is one value that you share between the form, the code samples and the response. Pass the setter as `onMark`, and pointing at a field marks it in all three.
::end
::only effect
`marked` is one value that you share between the form, the code samples and the response. Set it when `RequestedMark` arrives, and pointing at a field marks it in all three.
::end

### Keyboard

| Key                         | What it does                                  |
| --------------------------- | --------------------------------------------- |
| Tab                         | Moves through the fields.                     |
| Space                       | Turns a switch on or off.                     |
| ⌘ and Enter, Ctrl and Enter | Sends the request, from anywhere on the page. |

If something is wrong, the first field with a mistake gets the focus.

### Screen readers

A field in a list says which item it belongs to, such as "items 1 sku". Its description and its mistake are read with it.
