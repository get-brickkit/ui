import { useCallback, useEffect, useRef, useState } from "react";
import { DemoServer } from "@/demo/demo-server";
import type { RunState } from "~registry/core/run-state";
import { AgentRunScreen } from "~registry/react/agent-run-screen";
import { Button } from "~registry/react/button";
import { useAgentRun } from "~registry/react/use-agent-run";

let runs = 0;
const newServer = () => new DemoServer(`run_${++runs}`);

/** The run screen, fed by a server in this page whose network can be broken. */
export function LiveDemo() {
  // Null on the server and until the page is live, so both render the same.
  const [server, setServer] = useState<DemoServer | null>(null);
  const [stored, setStored] = useState<string | null>(null);
  const [reloading, setReloading] = useState(false);
  const [duplicate, setDuplicate] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [note, setNote] = useState("");
  const latest = useRef<RunState | null>(null);
  const reload = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    const first = newServer();
    setServer(first);
    return () => first.stop();
  }, []);
  useEffect(() => () => clearTimeout(reload.current), []);

  const keep = useCallback((run: RunState) => {
    latest.current = run;
  }, []);

  const restart = () => {
    server?.stop();
    const next = newServer();
    next.setDuplicate(duplicate);
    next.setShuffle(shuffle);
    setStored(null);
    setServer(next);
    setNote("A new run has started.");
  };

  const refresh = () => {
    if (!latest.current) return;
    // What a page would keep in sessionStorage before it goes away.
    setStored(JSON.stringify(latest.current));
    setReloading(true);
    setNote(
      `The page is gone. It kept the run up to event ${latest.current.lastSeq}, and the server goes on.`,
    );
    reload.current = setTimeout(() => {
      setReloading(false);
      setNote("The page is back and asked for the events it missed.");
    }, 1200);
  };

  return (
    <div>
      <fieldset
        disabled={!server || reloading}
        className="flex flex-wrap items-center gap-2"
      >
        <legend className="mb-2 text-sm font-medium">Break it</legend>
        <Button
          onClick={() => {
            server?.dropConnection();
            setNote("The connection is down for four seconds.");
          }}
        >
          Drop the connection
        </Button>
        <Button onClick={refresh}>Refresh the page</Button>
        <Button
          onClick={() => {
            server?.failAttempt();
            setNote(
              "The attempt that is running fails, or else the next one does.",
            );
          }}
        >
          Fail an attempt
        </Button>
        <Button
          onClick={() =>
            setNote(
              server?.approveFromAnotherTab()
                ? "Dana approved it in another tab."
                : "Nothing is waiting for approval right now.",
            )
          }
        >
          Approve from another tab
        </Button>
        <Button
          aria-pressed={duplicate}
          className="aria-pressed:border-foreground aria-pressed:bg-accent"
          onClick={() => {
            server?.setDuplicate(!duplicate);
            setDuplicate(!duplicate);
            setNote(
              duplicate
                ? "Each event arrives once."
                : "Every event now arrives twice.",
            );
          }}
        >
          Send events twice
        </Button>
        <Button
          aria-pressed={shuffle}
          className="aria-pressed:border-foreground aria-pressed:bg-accent"
          onClick={() => {
            server?.setShuffle(!shuffle);
            setShuffle(!shuffle);
            setNote(
              shuffle
                ? "Events arrive in order."
                : "Events now arrive in groups, last one first.",
            );
          }}
        >
          Send events out of order
        </Button>
        <Button variant="ghost" onClick={restart}>
          Start over
        </Button>
      </fieldset>
      <p
        role="status"
        className="mt-2 mb-3 min-h-5 text-sm text-muted-foreground"
      >
        {note}
      </p>
      <div className="min-h-176 sm:min-h-152">
        {server && !reloading ? (
          <Run
            key={server.runId}
            server={server}
            stored={stored}
            onState={keep}
          />
        ) : (
          <AgentRunScreen run={null} />
        )}
      </div>
    </div>
  );
}

function Run({
  server,
  stored,
  onState,
}: {
  server: DemoServer;
  stored: string | null;
  onState: (run: RunState) => void;
}) {
  const [initialState] = useState(() =>
    stored ? (JSON.parse(stored) as RunState) : undefined,
  );
  const agent = useAgentRun({
    runId: server.runId,
    subscribe: server.subscribe,
    sendDecision: server.sendDecision,
    ...(initialState ? { initialState } : {}),
  });
  useEffect(() => onState(agent.run), [agent.run, onState]);
  return (
    <AgentRunScreen
      run={agent.run}
      connection={agent.connection}
      submissions={agent.submissions}
      onDecide={agent.decide}
      onReconnect={agent.reconnect}
    />
  );
}
