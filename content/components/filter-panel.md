::only react
`filterGroups` makes the groups with their counts, and `filterRequests` applies the same filters to the list. The panel holds nothing itself.
::end
::only effect
`filterGroups` makes the groups with their counts, and `filterRequests` applies the same filters to the list. Your Model holds the filters. The panel sends `RequestedFilters` with the new ones on every change.
::end

A count ignores the choices in its own group, so it says how many requests you get by adding that option. Choices in one group are alternatives. The groups all have to match.

An option stays in its place when its count changes. Pass the values you know as the third argument of `filterGroups`, and they stay in your order, even when no request has them.

"Clear all" clears the search and the choices. It leaves the window of the chart alone, which has its own way back.

### Keyboard

| Key   | What it does                                 |
| ----- | -------------------------------------------- |
| Tab   | Moves through the search and the options.    |
| Space | Chooses an option, or takes the choice back. |

### Screen readers

Each group is a field set with its name. An option is a checkbox that says its name and its count. The bar under it shows the same count, so it is left out.
