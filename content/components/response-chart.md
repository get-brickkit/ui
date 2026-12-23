Pass one point for each stretch of time, oldest first. `responsePoints` makes them from your checks, and takes the middle one of each stretch.

```ts
const points = responsePoints(checks, {
  from: now - 24 * 3_600_000,
  to: now,
  stepMs: 900_000,
});
```

A point with `down` is an outage, and is marked. A point with neither a time nor `down` was not checked, and is a gap in the line. The line never goes on over either of them.

Pass the `state` of the service, so the number at the top says what is true now. `stateAt` in `core/uptime.ts` knows when nobody can tell any more.

### Keyboard

There is nothing to press, unless you offer another try after an error.

### Screen readers

The number and the facts beside it are text. Under the chart is a sentence that only a screen reader finds, with the shortest and the longest time, and how long there was no answer.
