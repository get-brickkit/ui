`groupFailures` makes the groups from your jobs, by the error of their last try. With many of them, let your database count them.

```ts
const groups = groupFailures(jobs);
```

Give a group `hopeless` when running it again cannot help, such as for an order that is gone. It then has no button to do so.

While a group still fails, it says when it last happened, and its button is quieter. Running it again would probably fail as well.

## How it went

Set `rerun` on a group once its jobs run again. It says how many worked, how many failed again and how many are still to come. Keep the group with a `count` of zero for as long as that is worth reading.

### Keyboard

| Key          | What it does                             |
| ------------ | ---------------------------------------- |
| Tab          | Goes to the buttons of each group.       |
| Enter, Space | Runs the group again, or shows its jobs. |

### Screen readers

Each reason is a heading, followed by how many jobs it has and what happened to them.
