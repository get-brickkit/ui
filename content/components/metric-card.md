The value is a number, and `unit` says how it reads. A rate is from 0 to 1, so 13% is `0.13`. Pass null when nothing has finished, because no errors in no requests is not an error rate of zero.

`historyOf` makes the history from a list of requests, with `errorRate`, `medianDuration` or `slowDuration`. They are in `core/requests.ts`, which comes with the request log and the traffic chart. A null in it leaves a hole. The line starts from zero and its top is the highest value, so it shows the shape and not the scale.

The card has the same size while it loads.

::only react
To get those functions without a component, add the item they are in.

::shadcn add @brick/request-data
::end
::only effect
To get those functions without a component, add the item they are in.

::shadcn add @brick-effect/request-data
::end

::only effect
Give each card a `key` when a view has more than one, such as its label.
::end

### Keyboard

There is nothing to press, apart from "Try again" when it failed to load.

### Screen readers

The label is a heading and the number is text. The picture is left out, and a sentence gives the lowest and the highest value in its place.
