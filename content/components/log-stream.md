Pass the lines that match, in any order. `findLines` searches them and `showLines` takes a window and leaves out levels. The search reads words, `"a phrase"` and fields such as `level:error`, `service:orders` or `order:ord_58232`.

```ts
const found = findLines(lines, search);
const shown = showLines(found, window, hidden);
```

The list is live, so it holds still while somebody reads it: while the pointer is on the rows, while the keyboard is in the list, while its top is out of view, and while a line is open. New lines are counted at the top, and a press on that number shows them.

A warning or an error that comes again and again is one row, which says how many times. An info line is always a row of its own, because it is there for its fields.

::only react
Hold the line that is open yourself, with `openId` and `onOpenChange`. It opens in its place, with its fields and the lines just before and after it. Pass `allLines` for that, because the search may have left them out. `actions` takes what else to do with it, such as a link to its trace.

`onPick` runs with the name and the value of a field that somebody pressed. `searchFor` makes a search of them.
::end
::only effect
Your Model holds the line that is open, as `openId`. Set `canOpen` to let somebody open one, which sends `RequestedOpen`. It opens in its place, with its fields and the lines just before and after it. Pass `allLines` for that, because the search may have left them out. The slot `actions` takes what else to do with it, such as a link to its trace: `slots: { actions: [link] }`.

Set `canPick` to let somebody press the value of a field, which sends `RequestedPick` with its name and value. `searchFor` makes a search of them.
::end

```ts
searchFor("order", "ord_58232"); // order:ord_58232
searchFor("total", "36.00 EUR"); // total:"36.00 EUR"
```

A line can come from anywhere, so nothing in it can act. Colours and other commands for a terminal are left out, and characters that nobody can see are written out, such as `\u202e`.

Pass your filters as `resetKey`. When they change, the list shows the new result at once, even when it holds still.

The list is a part of your page and has no scroll bar of its own, so a wheel or a finger on it moves the page. It starts with 40 rows, and "Show more" takes twice as many each time. Only the rows in view are in the page, so ten thousand of them scroll like ten. All rows have one height. A long message is cut in its row, and all of it is there when the line is open.

When something stays at the top of your page, such as a header, say how high it is. The number of new lines and the rows then stay below it.

```css
:root {
  --brick-top: 3.5rem;
}
```

### Keyboard

| Key                | What it does                                           |
| ------------------ | ------------------------------------------------------ |
| Tab                | Goes to the list, and then into the line that is open. |
| Arrow keys         | Go to the next or the previous line.                   |
| Page Up, Page Down | Go by as many rows as are in view.                     |
| Home, End          | Go to the first or the last line.                      |
| Enter, Space       | Open the line, or close it.                            |
| Escape             | Closes the line, and goes back to its row.             |

### Screen readers

It is a list, and each line is a button that says if it is open and its place among all of them, also when it is not in the page yet. New lines are not read out, because they never stop.
