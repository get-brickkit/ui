::only react
Pass the requests that match, in any order, and hold the order and the chosen request yourself.
::end
::only effect
Pass the requests that match, in any order. Your Model holds the order and the chosen request. The list sends `RequestedSort` and `RequestedSelection`, and changes when you pass the new value back.
::end

The list is live, so it holds still while somebody reads it: while the pointer is on the rows, while the keyboard is in the list, and while it is scrolled down. New requests are counted in the heading, and a press on that number shows them. A request that finishes does so in its place.

Pass your filters as `resetKey`. When they change, the list shows the new result at once, even when it holds still.

::only effect
Set `canClearFilters` while there are filters, and `canRetry` to offer another try after an error. Each adds a button that sends an event.
::end

Only the rows in view are in the page, so ten thousand of them scroll like ten. The rows have one height, which is `ROW_HEIGHT` in `core/request-log-styles.ts`. For the height of the list, set a class such as `h-96`.

### Keyboard

| Key                | What it does                                                 |
| ------------------ | ------------------------------------------------------------ |
| Tab                | Goes to the order, and then to the list as a whole.          |
| Arrow keys         | Choose the next or the previous request, or the other order. |
| Page Up, Page Down | Move by as many rows as are in view.                         |
| Home, End          | Choose the first or the last request.                        |

### Screen readers

It is a list box. Each request is an option that says its place among all of them, also when it is not in the page yet. New requests are not read out, because they never stop.
