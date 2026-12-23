Pass the incidents in any order, each with its steps in any order. What still goes on comes first, and then the newest. A step that arrives twice is shown once.

```ts
const incident: Incident = {
  id: "inc_42",
  title: "Payments does not answer",
  startedAt: Date.now() - 252_000,
  // It still goes on.
  endedAt: null,
  steps: [
    { id: "1", at: Date.now() - 252_000, tone: "bad", text: "No answer" },
  ],
};
```

`tone` is the colour of the square beside a step: `bad` when it got worse, and `good` when it got better. Say it in the text too, because not everybody sees the colour.

### Keyboard

There is nothing to press, unless you offer another try after an error.

### Screen readers

Each incident is an article with a heading, and its steps are a list. The time that goes on is not read out.
