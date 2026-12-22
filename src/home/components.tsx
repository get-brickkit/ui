import { Link } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import catalog from "@/generated/catalog.json";
import type { SendDecision } from "~registry/core/approval";
import { isRunOver } from "~registry/core/run-state";
import { AgentRunScreen } from "~registry/react/agent-run-screen";
import { EvalTable } from "~registry/react/eval-table";
import { McpInspector } from "~registry/react/mcp-inspector";
import { useAgentRun } from "~registry/react/use-agent-run";
import { EventServer } from "./event-server";
import {
  answer,
  CASES,
  COLUMNS,
  RESULTS,
  SELECTION,
  SERVERS,
} from "./exhibits";
import { eventsAfter, eventsSince, RUN_ID, runOf, SHOWN_AT } from "./refund";

/** What the registry has today, working, and then all of it as a list. */
export function Components() {
  return (
    <section className="section" aria-labelledby="components">
      <div className="opening">
        <h2 id="components">Ready to install</h2>
        <p>
          These are the real components, running on this page. The wall above is
          a demo, and its approval is the only panel you can install so far.
        </p>
      </div>
      <LiveRun />
      <div className="pair">
        <Exhibit name="eval-table">
          <EvalTable cases={CASES} columns={COLUMNS} results={RESULTS} />
        </Exhibit>
        <Exhibit name="mcp-inspector">
          <McpInspector
            servers={SERVERS}
            defaultSelection={SELECTION}
            onCall={answer}
          />
        </Exhibit>
      </div>
      {catalog.map((group) => (
        <div key={group.title} className="index">
          <h3>{group.title}</h3>
          <ul>
            {group.items.map((item) => (
              <li key={item.name}>
                <Link to={item.path}>
                  <b>{item.title}</b>
                  <span>{item.description}</span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}

const items = catalog.flatMap((group) => group.items);

/** A component from edge to edge, with its name and the way to its page. */
function Exhibit({
  name,
  aside,
  children,
}: {
  name: string;
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  const item = items.find((each) => each.name === name)!;
  return (
    <div className="exhibit">
      <div className="caption">
        <Link to={item.path}>{item.title}</Link>
        {aside}
      </div>
      {/* The frame of the component falls on the lines of the page. */}
      <div className="flush">
        <div>{children}</div>
      </div>
    </div>
  );
}

const STILL = { run: runOf(eventsSince(0)), now: SHOWN_AT * 1000 };

/** A run that waits for the visitor, and goes on with what they decide. */
function LiveRun() {
  // Null on the server and until the page is live, when the run gets its times.
  const [origin, setOrigin] = useState<number | null>(null);
  const [over, setOver] = useState(false);
  const begin = () => {
    setOrigin(Date.now() - SHOWN_AT * 1000);
    setOver(false);
  };
  useEffect(begin, []);
  return (
    <Exhibit
      name="agent-run-screen"
      aside={
        <button
          type="button"
          className="act"
          aria-disabled={!over}
          onClick={() => over && begin()}
        >
          Run it again
        </button>
      }
    >
      {origin === null ? (
        <AgentRunScreen {...STILL} connection={{ status: "live" }} />
      ) : (
        <Follow key={origin} origin={origin} onOver={() => setOver(true)} />
      )}
    </Exhibit>
  );
}

function Follow({ origin, onOver }: { origin: number; onOver: () => void }) {
  const [log] = useState(() => eventsSince(origin));
  const [server] = useState(() => new EventServer(log));
  const [initialState] = useState(() => runOf(log));
  const timers = useRef<Array<ReturnType<typeof setTimeout>>>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const sendDecision = useCallback<SendDecision>(
    ({ decision, reason }) =>
      new Promise((sent) => {
        const later = (seconds: number, run: () => void) =>
          timers.current.push(setTimeout(run, seconds * 1000));
        later(0.5, () => sent(null));
        for (const [second, body] of eventsAfter(decision, reason ?? "")) {
          later(0.6 + second, () => server.append(body));
        }
      }),
    [server],
  );
  const agent = useAgentRun({
    runId: RUN_ID,
    subscribe: server.subscribe,
    sendDecision,
    initialState,
  });
  const over = isRunOver(agent.run);
  useEffect(() => {
    if (over) onOver();
    // The parent makes a new function on each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [over]);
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
