---
title: Event stream
description: Send your agent's events to the browser, and pick up again after the last one that arrived.
---

A run is a list of events. Your server numbers them and keeps them. The browser asks for the events after the last one it has, applies them in order, and draws the result.

`useAgentRun` does the asking and the applying. You give it one function that opens a stream. The stream can be server-sent events, a WebSocket, long polling or anything else that calls back with events.

## What an event looks like

Every event has a `seq`, a time and a type.

```json
{
  "seq": 12,
  "at": 1766400003000,
  "type": "tool.started",
  "callId": "call_7",
  "name": "deploys.rollback"
}
```

`seq` starts at 1 and grows by exactly 1 within a run. That is how the browser notices a missing event. `at` is in milliseconds since 1970.

| Type                     | Fields                                                    | What happened                                       |
| ------------------------ | --------------------------------------------------------- | --------------------------------------------------- |
| `run.started`            | `title?`                                                  | The run began.                                      |
| `run.finished`           |                                                           | It ended well.                                      |
| `run.failed`             | `error`                                                   | It gave up.                                         |
| `run.cancelled`          | `reason?`                                                 | Somebody stopped it.                                |
| `text.delta`             | `messageId`, `delta`                                      | The model wrote more text.                          |
| `tool.started`           | `callId`, `name`, `title?`, `messageId?`, `parentCallId?` | The model began a tool call.                        |
| `tool.input.delta`       | `callId`, `delta`                                         | More of the arguments' JSON text.                   |
| `tool.input.completed`   | `callId`, `input`                                         | The arguments are complete.                         |
| `approval.requested`     | `callId`, `summary?`, `risk?`, `expiresAt?`               | The call waits for a person.                        |
| `approval.resolved`      | `callId`, `decision`, `decidedBy?`, `reason?`             | Somebody approved or denied it.                     |
| `approval.expired`       | `callId`                                                  | Nobody did in time.                                 |
| `tool.attempt.started`   | `callId`, `attempt`                                       | The tool began to run.                              |
| `tool.attempt.failed`    | `callId`, `attempt`, `error`, `retryAt?`                  | It failed. With `retryAt` there is another attempt. |
| `tool.attempt.succeeded` | `callId`, `attempt`, `output`                             | It worked.                                          |

`messageId` or `parentCallId` on `tool.started` says which step the call belongs to, and the timeline nests it there. An approval comes before the first attempt of its call.

The types are in `brick/core/run-events.ts`. An event of a type the browser does not know is counted and otherwise ignored, so you can add types to your server first.

## Send the events from your server

This handler works in any runtime with web `Request` and `Response`. It reads where to start from `after`, or from `Last-Event-ID` when the browser's own `EventSource` connects again.

::code event-stream-server.ts server.ts

`events` is your own code. It has to give the stored events after `afterSeq` first, and then the new ones, with none missing between the two.

## Read them in the browser

::code event-stream.tsx run.tsx

`parseRunEvent` checks an event that came over the network and throws when a field is missing. `onError` then opens the stream again.

The example closes the `EventSource` on an error on purpose. It would connect again by itself, but it would not wait longer each time, and the screen could not say that the connection is down.

## Keep a run through a refresh

`run` is plain JSON. Store it, and give it back as `initialState`. The stream then starts after the last event in it.

::code resume.tsx

Without a stored state the browser asks for every event from the start and ends in the same place. Storing it saves the replay.

## See what arrived

`onTrace` is called for every event that arrives, with what became of it, and for every connect and drop. Use it for a log while you connect your own stream. The Resilience guide has [one that you can break](/docs/resilience).

::code trace.ts

| Outcome     | What it means                                                             |
| ----------- | ------------------------------------------------------------------------- |
| `applied`   | It was the next one. `released` says how many held events it let through. |
| `duplicate` | It was here already. Nothing changed.                                     |
| `held`      | It skipped ahead. It waits for the event in `waitingFor`.                 |
