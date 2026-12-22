import type { SubscribeToRun } from "~registry/core/run-controller";

/** An event stream that records who is connected and is driven by the test. */
export function fakeTransport() {
  type Args = Parameters<SubscribeToRun>[0];
  const calls: (Args & { open: boolean })[] = [];
  const subscribe: SubscribeToRun = (args) => {
    const entry = { ...args, open: true };
    calls.push(entry);
    return () => {
      entry.open = false;
    };
  };
  return {
    calls,
    subscribe,
    open: () => calls.filter((call) => call.open),
    last: () => calls.at(-1)!,
  };
}
