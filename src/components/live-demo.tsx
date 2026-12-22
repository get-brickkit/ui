import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { RotateCcw } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { DemoServer } from "@/demo/demo-server";
import { addToLog, outcomeText, type LogLine } from "@/demo/trace-log";
import type { TraceEntry } from "~registry/core/run-controller";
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
  const [note, setNote] = useState(FIRST_NOTE);
  const [log, setLog] = useState<readonly LogLine[]>([]);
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
  const trace = useCallback(
    (entry: TraceEntry) => setLog((lines) => addToLog(lines, entry)),
    [],
  );

  const restart = () => {
    server?.stop();
    const next = newServer();
    next.setDuplicate(duplicate);
    next.setShuffle(shuffle);
    setStored(null);
    setLog([]);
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
        className="flex flex-wrap items-center gap-x-5 gap-y-3"
      >
        <legend className="mb-2 text-sm font-medium">Break it</legend>
        <div className="flex flex-wrap items-center gap-2">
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
        </div>
        <Mode
          label="Every event twice"
          on={duplicate}
          onChange={(on) => {
            server?.setDuplicate(on);
            setDuplicate(on);
            setNote(
              on ? "Every event now arrives twice." : "Events arrive once.",
            );
          }}
        />
        <Mode
          label="Out of order"
          on={shuffle}
          onChange={(on) => {
            server?.setShuffle(on);
            setShuffle(on);
            setNote(
              on
                ? "Events now arrive in groups, last one first."
                : "Events arrive in order.",
            );
          }}
        />
        <Button variant="ghost" className="sm:ml-auto" onClick={restart}>
          <RotateCcw aria-hidden="true" />
          Start over
        </Button>
      </fieldset>
      <p
        role="status"
        className="mt-2 mb-3 min-h-10 text-sm text-muted-foreground sm:min-h-5"
      >
        {note}
      </p>
      <div className="min-h-205 lg:min-h-139">
        {server && !reloading ? (
          <Run
            key={server.runId}
            server={server}
            stored={stored}
            onState={keep}
            onTrace={trace}
          />
        ) : (
          <AgentRunScreen run={null} />
        )}
      </div>
      <EventLog lines={log} />
    </div>
  );
}

const FIRST_NOTE =
  "An agent on a server in this page. Its run goes on, whatever you do to the connection.";

/** Stays on until it is switched off, unlike the buttons beside it. */
function Mode({
  label,
  on,
  onChange,
}: {
  label: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium">
      <Switch
        checked={on}
        onCheckedChange={onChange}
        className="inline-flex h-4 w-7 shrink-0 cursor-pointer items-center rounded-full bg-muted-foreground/60 p-0.5 transition-colors data-checked:bg-foreground motion-reduce:transition-none"
      >
        <SwitchThumb className="block size-3 rounded-full bg-background transition-transform duration-150 data-checked:translate-x-3 motion-reduce:transition-none" />
      </Switch>
      {label}
    </label>
  );
}

function Run({
  server,
  stored,
  onState,
  onTrace,
}: {
  server: DemoServer;
  stored: string | null;
  onState: (run: RunState) => void;
  onTrace: (entry: TraceEntry) => void;
}) {
  const [initialState] = useState(() =>
    stored ? (JSON.parse(stored) as RunState) : undefined,
  );
  const agent = useAgentRun({
    runId: server.runId,
    subscribe: server.subscribe,
    sendDecision: server.sendDecision,
    onTrace,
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

/** What arrived, and what the controller did with it. */
function EventLog({ lines }: { lines: readonly LogLine[] }) {
  return (
    <section aria-labelledby="event-log" className="mt-6">
      <h2 id="event-log" className="text-sm font-medium">
        What the connection did
      </h2>
      <div
        // Not a live region: it would read out every event.
        tabIndex={0}
        role="region"
        aria-labelledby="event-log"
        className="mt-2 h-44 overflow-y-auto border-y border-border py-1"
      >
        <table className="w-full table-fixed text-left font-mono text-xs leading-6 tabular-nums">
          <colgroup>
            <col className="w-24" />
            <col className="w-36 sm:w-56" />
            <col />
          </colgroup>
          <thead className="sr-only">
            <tr>
              <th scope="col">Events</th>
              <th scope="col">Type</th>
              <th scope="col">Outcome</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr key={line.id} className="align-top">
                {line.kind === "events" ? (
                  <>
                    <td className="pr-3 text-muted-foreground">
                      {line.from === line.to
                        ? line.from
                        : `${line.from} to ${line.to}`}
                    </td>
                    <td className="truncate pr-3">{line.event}</td>
                    <td
                      className={
                        line.duplicates + line.held > 0
                          ? "text-gopher-ink"
                          : "text-muted-foreground"
                      }
                    >
                      {outcomeText(line)}
                    </td>
                  </>
                ) : (
                  <td colSpan={3} className="text-foreground">
                    {line.kind === "drop"
                      ? `Dropped. ${line.message}`
                      : line.afterSeq === 0
                        ? "Connected, and asked for every event."
                        : `Connected, and asked for events after ${line.afterSeq}.`}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
