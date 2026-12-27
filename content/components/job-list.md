Pass the ones that wait in the order that they run in, which only your server knows. The others can be in any order. Without a state, the list shows all that have started, the latest first. A job stands at its first start, so a new try does not move it.

While the pointer or the keyboard is in the list, or a job is open, the order stays as it is. Each job still shows its state at the moment, and a button says how many came since.

::only react
Hold the open job yourself, with `openId` and `onOpenChange`. `detail` is what to show under it, such as the [job details](/docs/components/job-details).
::end
::only effect
Your Model holds the open job, as `openId`. Set `canOpen` to let somebody open one, which sends `RequestedOpen`. The slot `detail` is what to show under it, such as the [job details](/docs/components/job-details): `slots: { detail: [details] }`.
::end

## Search

`findJobs` finds the jobs that have every word somewhere: in the id, the name, the queue, the data, a worker or an error. With more jobs than you load, search on your server and pass `counts`.

### Keyboard

| Key          | What it does                                       |
| ------------ | -------------------------------------------------- |
| /            | Goes to the search.                                |
| Down, Up     | Go through the jobs, from the search and back.     |
| Enter, Space | Open the job, or close it.                         |
| Escape       | Closes the job that is open, or clears the search. |

### Screen readers

Each job is a button with its name, what it does and its state in words. It says if it is open. The states above the list are buttons that say if they are pressed.
