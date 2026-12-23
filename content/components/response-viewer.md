Give it the status, the body as text and how long it took. The headers, the size and the timing are optional.

```ts
const start = performance.now();
const answer = await fetch(url, init);
const response: ApiResponse = {
  status: answer.status,
  headers: [...answer.headers],
  body: await answer.text(),
  durationMs: performance.now() - start,
};
```

Pass the body as text and not as parsed JSON. The viewer then shows a long number exactly as it was sent, which `JSON.parse` would change.

A status of 400 or 500 is an answer too. `error` is for a server that could not be reached, when there is no status at all.

`timing` splits the time into connecting, waiting and receiving. A browser does not tell you these for another site, so leave it out when you do not know.

A body shows 300 lines at first, and more when somebody asks. Copy always takes all of it.

::only react
`actions` takes more controls at the right of the title, such as a [button that copies the type](/docs/components/copy-type).
::end
::only effect
The slot `actions` takes more controls at the right of the title, such as a [button that copies the type](/docs/components/copy-type): `ResponseViewer(h, { props, slots: { actions: [control] } })`.
::end

### Keyboard

| Key          | What it does                                 |
| ------------ | -------------------------------------------- |
| Tab          | Moves to the body and through what can fold. |
| Enter, Space | Folds a part of the body, or opens it.       |

### Screen readers

The status, its meaning and the time are announced when the answer arrives. The bar is left out, because the same times stand under it.
