`readEndpoints` makes the groups from an OpenAPI 3 document, which is the parsed JSON.

```ts
const document = await (await fetch("/openapi.json")).json();
const groups = readEndpoints(document);
```

An endpoint is in the group of its first tag. The id is its method and its path, such as `POST /orders`. Pass it to `readOperation` to get everything about the endpoint.

::only react
You hold the id of the endpoint that is open. The search belongs to the list.
::end
::only effect
Your Model holds the id of the endpoint that is open, and `RequestedSelection` asks for another one. The search belongs to the list.
::end

The search finds every word in the method, the path, the title or the group, and underlines what it found.

### Keyboard

| Key          | What it does                                         |
| ------------ | ---------------------------------------------------- |
| /            | Goes to the search, from anywhere on the page.       |
| Down, Up     | Moves from the search into the list, and through it. |
| Home, End    | Moves to the first or the last endpoint.             |
| Enter, Space | Opens the endpoint.                                  |
| Enter        | In the search, opens the only endpoint that is left. |

The `/` key does nothing special while somebody types in another field.

### Screen readers

Each endpoint is a button that says its method and its path. The one that is open is marked as the current one, and a deprecated one says so.
