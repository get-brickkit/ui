The code shows the same call that the form reports, so what people copy is what they would send.

::only react

```tsx
const { call } = readDraft(operation, draft);
return <CodeSamples operation={operation} call={call} />;
```

::end
::only effect

```ts
const { call } = readDraft(operation, draft);
CodeSamples(h, { props: { operation, call } });
```

::end

It has cURL, TypeScript, Python, Go, Ruby, PHP, Java, C#, Rust and Swift, in a list with a search. `languages` says which ones there are and in what order. `defaultLanguage` says which one shows first.

::only react

```tsx
<CodeSamples
  operation={operation}
  call={call}
  languages={["go", "typescript", "curl"]}
  defaultLanguage="typescript"
/>
```

::end
::only effect

```ts
CodeSamples(h, {
  props: {
    operation,
    call,
    languages: ["go", "typescript", "curl"],
    defaultLanguage: "typescript",
  },
});
```

::end

The code uses what comes with the language. Python needs `requests`. Rust needs `reqwest` with its `json` feature, `serde_json`, and an async runtime such as `tokio`.

`readDraft` leaves out a field that has a mistake in it. A value in the path that is still missing stays `{id}`.

Whatever somebody types is quoted for the language it lands in. Characters that nobody can see are written out, such as `\u202e`.

A secret never gets into the code. The token of the API is `$TOKEN` or `token`, and a password in the body becomes a name too. A field counts as a secret when the document gives it the format `password`, or when its name says so.

### Keyboard

| Key          | What it does                                                       |
| ------------ | ------------------------------------------------------------------ |
| Enter, Space | Opens the list of languages, with the focus in its search.         |
| Up, Down     | Moves through the languages that were found.                       |
| Enter        | In the list, chooses the language and goes back to where you were. |
| Escape       | Closes the list.                                                   |
| Tab          | Moves to the copy button and to the code.                          |

### Screen readers

The language is a list that says which one is chosen, and how many the search found. The code is one block of text, and copying it is announced.
