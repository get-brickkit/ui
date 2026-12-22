::code eval-table.tsx evals.tsx

Leave a case out of `results` while it has not run. It then counts as missing. The pass rate is a share of the finished cases and never of all of them, so a run that is half done does not look worse than it is. An error counts as finished and not passed.

A regression is a case that passes in the baseline and fails or breaks in another column. Cases without a result are not compared.

### Keyboard

| Key            | What it does                                                                       |
| -------------- | ---------------------------------------------------------------------------------- |
| Tab            | Moves through the filter, the baseline, the table, the column heads and the cases. |
| Arrow keys     | Change the filter, or scroll the table sideways when it has the focus.             |
| Enter or Space | Sorts by a column, or opens and closes a case.                                     |

### Screen readers

It is a table with row and column heads, and the heads say how it is sorted. A case is a button that says whether it is open. When the last result is in, that is read out once.
