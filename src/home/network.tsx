import { Link } from "@tanstack/react-router";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { RunSnapshot, TraceEntry } from "~registry/core/run-controller";
import {
  emptyRun,
  findTool,
  isRunOver,
  reduceRun,
} from "~registry/core/run-state";
import { ToolCallDetail } from "~registry/react/tool-call";
import { useAgentRun } from "~registry/react/use-agent-run";
import { EventServer } from "./event-server";
import { cells, explain, firstEvents, LAST, STORY } from "./stream";
import { useRunning } from "./use-running";

const EVERY_MS = 900;
const NOBODY: ReadonlySet<number> = new Set();

type Trouble = "drop" | "twice" | "lose";
const TROUBLE: Record<Trouble, [button: string, said: string]> = {
  drop: ["Drop the connection", "The connection is cut for three seconds."],
  twice: ["Send one twice", "The next event is sent twice."],
  lose: ["Lose one", "The next event is lost on the way."],
};

/** A run whose events can be watched on their way, over a bad network. */
export function Network() {
  const area = useRef<HTMLElement>(null);
  const { running, playing, setPlaying } = useRunning(area);
  // Null on the server and until the page is live, so both render the same.
  const [round, setRound] = useState<number | null>(null);
  const [said, setSaid] = useState("");
  const trouble = useRef<Trouble | null>(null);
  useEffect(() => setRound(1), []);
  const next = useCallback(() => setRound((number) => (number ?? 0) + 1), []);

  // Pressed at a bad moment, it happens to the next event that can take it.
  const [presses, setPresses] = useState(0);
  const controls = (
    <div className="caption">
      <div className="flex flex-wrap gap-2">
        {(Object.keys(TROUBLE) as Trouble[]).map((kind) => (
          <button
            key={kind}
            type="button"
            className="act"
            onClick={() => {
              trouble.current = kind;
              setPresses(presses + 1);
              setPlaying(true);
              setSaid(TROUBLE[kind][1]);
            }}
          >
            {TROUBLE[kind][0]}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="act w-14"
        onClick={() => setPlaying(!playing)}
      >
        {playing ? "Pause" : "Play"}
      </button>
    </div>
  );
  return (
    <section ref={area} className="section" aria-labelledby="network">
      <div className="statement">
        <h2 id="network">It keeps working when the network does not</h2>
      </div>
      {round === null ? (
        <Picture snapshot={STILL} sent={SHOWN} now={0} controls={controls} />
      ) : (
        <Round
          key={round}
          number={round}
          running={running}
          trouble={trouble}
          presses={presses}
          onOver={next}
          controls={controls}
        />
      )}
      <p role="status" className="sr-only">
        {said}
      </p>
    </section>
  );
}

const SHOWN = 7;
const STILL = {
  run: firstEvents(SHOWN, 0).reduce(reduceRun, emptyRun("round 0")),
  connection: { status: "live" },
} as const;

function Round({
  number,
  running,
  trouble,
  presses,
  onOver,
  controls,
}: {
  number: number;
  running: boolean;
  trouble: { current: Trouble | null };
  presses: number;
  onOver: () => void;
  controls: ReactNode;
}) {
  const [log] = useState(() =>
    firstEvents(number === 1 ? SHOWN : 2, Date.now()),
  );
  const runId = `round ${number}`;
  const [initialState] = useState(() => log.reduce(reduceRun, emptyRun(runId)));
  const [server] = useState(() => new EventServer(log));
  const [sent, setSent] = useState(log.length);
  const [copied, setCopied] = useState(NOBODY);
  const onTrace = useCallback((entry: TraceEntry) => {
    if (entry.type === "event" && entry.outcome === "duplicate") {
      setCopied((all) => new Set([...all, entry.seq]));
    }
  }, []);
  const agent = useAgentRun({
    runId,
    subscribe: server.subscribe,
    initialState,
    onTrace,
    retryDelayMs: 900,
    maxRetryDelayMs: 1500,
    gapTimeoutMs: 2600,
  });
  const live = agent.connection.status === "live";
  const over = isRunOver(agent.run);

  const step = useRef(() => {});
  useEffect(() => {
    step.current = () => {
      const [, body] = STORY[sent] ?? [];
      // The end of a run closes the stream, so nothing can happen to it.
      const kind = live && sent < LAST - 1 ? trouble.current : null;
      if (kind) trouble.current = null;
      if (kind === "drop") return server.drop(3000);
      if (!body) return;
      const event =
        body.type === "tool.attempt.failed"
          ? { ...body, retryAt: Date.now() + EVERY_MS }
          : body;
      server.append(event, kind === "twice" ? 2 : kind === "lose" ? 0 : 1);
      setSent(sent + 1);
    };
  });
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => step.current(), EVERY_MS);
    return () => clearInterval(timer);
  }, [running]);
  useEffect(() => {
    // A press shows at once, without waiting for the next event.
    if (trouble.current) step.current();
  }, [presses, trouble]);
  useEffect(() => {
    if (!over || !running) return;
    const timer = setTimeout(onOver, 3000);
    return () => clearTimeout(timer);
  }, [over, running, onOver]);

  return (
    <Picture snapshot={agent} sent={sent} copied={copied} controls={controls} />
  );
}

function Picture({
  snapshot,
  sent,
  copied = NOBODY,
  now,
  controls,
}: {
  snapshot: Pick<RunSnapshot, "run" | "connection">;
  sent: number;
  copied?: ReadonlySet<number>;
  now?: number;
  controls: ReactNode;
}) {
  const { run, connection } = snapshot;
  return (
    <>
      {controls}
      <ol className="events" aria-label="Events of the run">
        {cells(run, sent, copied).map(({ seq, is, label }) => (
          <li key={seq} data-is={is}>
            <b>{seq}</b>
            <span>{label}</span>
          </li>
        ))}
      </ol>
      <div className="arrival">
        <div>
          <p className="says">{explain({ run, connection }, sent, copied)}</p>
          <p>
            <Link
              to="/docs/$"
              params={{ _splat: "resilience" }}
              className="more"
            >
              Break a whole agent run in the Resilience guide
            </Link>
          </p>
        </div>
        <div className="arrives">
          <ToolCallDetail call={findTool(run, "order")!} now={now} />
        </div>
      </div>
    </>
  );
}
