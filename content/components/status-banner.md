Pass every service, and the banner works out the sentence. It names what is down, or slow, and says since when.

```ts
const services: Service[] = [
  {
    id: "payments",
    name: "Payments",
    state: "down",
    since: Date.now() - 252_000,
    checkedAt: Date.now() - 12_000,
    everyMs: 30_000,
    durationMs: null,
    days: [],
  },
];
```

The state of a service is only true for a while. When three checks in a row are missing, the banner says that it cannot tell, and not that everything is up. This also covers a connection that was lost, because `checkedAt` stops moving then.

The dots are in the colour of the state, and never behind the words. They stand still for people who asked for less motion, and stop while nobody can see them.

### Keyboard

There is nothing to press, unless you offer another try after an error.

### Screen readers

The sentence is a heading. When it changes, it is read out once. The time in the line below goes on without a word.
