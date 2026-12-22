::code agent-run.tsx run.tsx

The hook returns `run`, `connection` and `submissions`, which are plain data, and two functions: `decide(callId, decision, reason)` and `reconnect()`. [Event stream](/docs/event-stream) explains `subscribe` and has a complete example.

The hook is a few lines around `RunController` in `brick/core/run-controller.ts`, which does not know React. Use the controller directly in a worker or a test.

### Rules

- One stream is open at a time, also in StrictMode.
- A new `runId` closes the old stream and starts from nothing.
- `subscribe` and `sendDecision` may be new functions on every render. The next connection uses the new one, and the open stream stays.
- `initialState` of another run is ignored.
- When the run is over, the stream is closed and stays closed.
