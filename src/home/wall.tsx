import { Link } from "@tanstack/react-router";
import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from "react";
import {
  BROKEN,
  clockText,
  decide,
  errorRate,
  errorTone,
  INSTANCES,
  isFailing,
  JOBS,
  PHASES,
  POINTS,
  services,
  ship,
  STABLE,
  start,
  tick,
  TICK_MS,
  TICK_SECONDS,
  timeLeft,
  trace,
  uptime,
  type Incident,
  type LogLine,
  type Tone,
} from "./incident";
import { useRunning } from "./use-running";

/** Made once, so the server and the first client render draw the same wall. */
const FIRST = start(7);

type Of = { incident: Incident };
const ms = (value: number) => `${value.toLocaleString("en")}ms`;

/** The seconds go when there is no room for them. */
function Clock({ at }: { at: number }) {
  const text = clockText(at);
  return (
    <time>
      {text.slice(0, 5)}
      <span>{text.slice(5)}</span>
    </time>
  );
}

/** Nine panels that watch one incident. The hero is the first cell. */
export function Wall({ children }: { children: ReactNode }) {
  const wall = useRef<HTMLDivElement>(null);
  const [incident, setIncident] = useState(FIRST);
  const { running, playing, setPlaying } = useRunning(wall);
  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setIncident(tick), TICK_MS);
    return () => clearInterval(timer);
  }, [running]);
  // Says what the visitor did, and nothing that the wall does by itself.
  const [said, setSaid] = useState("");
  const act = (next: (state: Incident) => Incident, words: string) => {
    setIncident(next);
    // Something has to come of it, also while the wall is paused.
    setPlaying(true);
    setSaid(words);
  };
  return (
    <div ref={wall} className="wall">
      <div className="hero">{children}</div>
      <Metrics
        incident={incident}
        playing={playing}
        onToggle={() => setPlaying(!playing)}
      />
      <Logs incident={incident} />
      <Approval
        incident={incident}
        onDecide={(approve) =>
          act(
            (state) => decide(state, approve),
            approve ? "You approved the rollback." : "You denied the rollback.",
          )
        }
      />
      <Deploy
        incident={incident}
        onShip={() => act(ship, `${BROKEN} is rolling out.`)}
      />
      <Queue incident={incident} />
      <Trace incident={incident} />
      <Services incident={incident} />
      <Audit incident={incident} />
      <Uptime incident={incident} />
      <p role="status" className="sr-only">
        {said}
      </p>
    </div>
  );
}

function Panel({
  name,
  title,
  aside,
  tone,
  marked = false,
  children,
  ...events
}: {
  name: string;
  title: string;
  aside?: ReactNode;
  tone?: Tone;
  /** Tints the whole panel in its tone. */
  marked?: boolean;
  children: ReactNode;
} & Pick<ComponentProps<"section">, "onPointerEnter" | "onPointerLeave">) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="panel"
      data-panel={name}
      data-tone={tone}
      data-marked={marked || undefined}
      {...events}
    >
      <header>
        <h2 id={id}>{title}</h2>
        {aside}
      </header>
      {children}
    </section>
  );
}

const TOP = 16;
const CHART = { width: 360, height: 120 };
const chartX = (index: number) =>
  ((index / (POINTS - 1)) * CHART.width).toFixed(1);
const chartY = (value: number) =>
  (114 - (Math.min(value, TOP) / TOP) * 104).toFixed(1);

function Metrics({
  incident,
  playing,
  onToggle,
}: Of & { playing: boolean; onToggle: () => void }) {
  const line = incident.errors
    .map(
      (value, index) => `${index ? "L" : "M"}${chartX(index)} ${chartY(value)}`,
    )
    .join("");
  const phase = PHASES[incident.phase];
  const failing = isFailing(incident);
  return (
    <Panel
      name="metrics"
      title="Checkout errors"
      tone={errorTone(incident)}
      marked={failing}
      aside={
        <div className="live">
          <span className="state" data-tone={failing ? "bad" : phase.tone}>
            {phase.label}
          </span>
          <button type="button" className="act" onClick={onToggle}>
            {playing ? "Pause" : "Play"}
          </button>
        </div>
      }
    >
      <p className="figure">
        {errorRate(incident).toFixed(1)}
        <span>%</span>
      </p>
      <svg
        viewBox={`0 0 ${CHART.width} ${CHART.height}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          className="area"
          d={`${line}L${CHART.width} ${CHART.height}L0 ${CHART.height}Z`}
        />
        <path className="line" d={line} />
        {incident.deploys.map((at) => (
          <line
            key={incident.time - at * TICK_SECONDS}
            x1={chartX(at)}
            x2={chartX(at)}
            y1="0"
            y2={CHART.height}
          />
        ))}
      </svg>
      <footer>
        <span>12 minutes ago</span>
        <span>now</span>
      </footer>
    </Panel>
  );
}

const ROWS = 9;

function Logs({ incident }: Of) {
  const [onlyErrors, setOnlyErrors] = useState(false);
  // The lines as they were when the pointer came, so they can be read.
  const [held, setHeld] = useState<LogLine[] | null>(null);
  const lines = (held ?? incident.logs)
    .filter((line) => !onlyErrors || line.level === "error")
    .slice(-ROWS);
  return (
    <Panel
      name="logs"
      title="Live logs"
      // A tap on a phone is not somebody who stays to read.
      onPointerEnter={(event) =>
        event.pointerType === "mouse" && setHeld(incident.logs)
      }
      onPointerLeave={() => setHeld(null)}
      aside={
        <>
          <span className="held" aria-hidden="true">
            {held ? "Held while you read" : null}
          </span>
          <div role="group" aria-label="Which lines" className="pick">
            {(["All", "Errors"] as const).map((label) => (
              <button
                key={label}
                type="button"
                aria-pressed={onlyErrors === (label === "Errors")}
                onClick={() => setOnlyErrors(label === "Errors")}
              >
                {label}
              </button>
            ))}
          </div>
        </>
      }
    >
      <ol className="lines">
        {lines.map(({ id, at, level, service, text }) => (
          <li key={id} data-level={level}>
            <Clock at={at} />
            <em>{level}</em>
            <span>{service}</span>
            <p>{text}</p>
          </li>
        ))}
        {lines.length === 0 ? <li>No errors in this window.</li> : null}
      </ol>
    </Panel>
  );
}

function approvalText(incident: Incident): [status: string, text: string] {
  switch (incident.phase) {
    case "asking":
      return [
        "Needs you",
        `Errors started with the last deploy. Expires in ${timeLeft(incident)}.`,
      ];
    case "rolling":
      return [
        "Approved",
        `${incident.decidedBy} approved it. Two instances at a time.`,
      ];
    case "denied":
      return [
        "Denied",
        `${incident.decidedBy} denied it. Errors are still climbing.`,
      ];
    default:
      return [
        "Nothing waiting",
        "A rollback asks for a person here before it touches production.",
      ];
  }
}

function Approval({
  incident,
  onDecide,
}: Of & { onDecide: (approve: boolean) => void }) {
  const asking = incident.phase === "asking";
  const [status, text] = approvalText(incident);
  const tone =
    asking || incident.phase === "denied" ? "waiting" : ("good" as const);
  // Not `disabled`, which would drop the focus of whoever just pressed it.
  const button = (approve: boolean) => ({
    type: "button" as const,
    "aria-disabled": !asking,
    onClick: () => asking && onDecide(approve),
  });
  return (
    <Panel
      name="approval"
      title="Roll back checkout"
      tone={tone}
      marked={asking}
      aside={
        <span className="state" data-tone={tone}>
          {status}
        </span>
      }
    >
      <p className="note">{text}</p>
      <dl>
        <div>
          <dt>from</dt>
          <dd>{BROKEN}</dd>
        </div>
        <div>
          <dt>to</dt>
          <dd>{STABLE}</dd>
        </div>
        <div>
          <dt>instances</dt>
          <dd>{INSTANCES}, two at a time</dd>
        </div>
      </dl>
      <Link
        to="/docs/$"
        params={{ _splat: "components/approval-card" }}
        className="more"
      >
        See the approval card
      </Link>
      <div className="answers">
        <button {...button(false)}>Deny</button>
        <button {...button(true)} className="yes">
          Approve
        </button>
      </div>
    </Panel>
  );
}

function Deploy({ incident, onShip }: Of & { onShip: () => void }) {
  const { label, tone } = PHASES[incident.phase];
  const ready = incident.phase === "healthy";
  return (
    <Panel
      name="deploy"
      title="Production"
      aside={
        <span className="state" data-tone={tone}>
          {label}
        </span>
      }
    >
      <p className="versions">
        <code>{STABLE}</code>
        <span aria-hidden="true" />
        <span className="sr-only">to</span>
        <code>{BROKEN}</code>
      </p>
      <div className="instances" aria-hidden="true">
        {Array.from({ length: INSTANCES }, (_, index) => (
          <i
            key={index}
            data-is={
              index < incident.updated
                ? isFailing(incident)
                  ? "bad"
                  : "new"
                : undefined
            }
          />
        ))}
      </div>
      <footer>
        <span>
          {incident.updated} of {INSTANCES} on {BROKEN}
        </span>
        <button
          type="button"
          className="act"
          aria-disabled={!ready}
          onClick={() => ready && onShip()}
        >
          Ship a bad deploy
        </button>
      </footer>
    </Panel>
  );
}

function Queue({ incident }: Of) {
  const { failed, running, waiting } = incident.jobs;
  const is = (index: number) =>
    index < failed
      ? "failed"
      : index < failed + running
        ? "running"
        : index < failed + running + waiting
          ? "waiting"
          : undefined;
  return (
    <Panel
      name="queue"
      title="send-receipt"
      aside={<span className="aside">job queue</span>}
    >
      <div className="jobs" aria-hidden="true">
        {Array.from({ length: JOBS }, (_, index) => (
          <i key={index} data-is={is(index)} />
        ))}
      </div>
      <footer className="key">
        {Object.entries({ running, waiting, failed }).map(([name, number]) => (
          <span key={name}>
            <i data-is={name} aria-hidden="true" />
            {number} {name}
          </span>
        ))}
      </footer>
    </Panel>
  );
}

function Trace({ incident }: Of) {
  return (
    <Panel
      name="trace"
      title="POST /orders"
      aside={<span className="aside">{ms(Math.round(incident.latency))}</span>}
    >
      <ul className="spans">
        {trace(incident).map(({ name, from, size, latency, failed }) => (
          <li key={name} data-failed={failed || undefined}>
            <span>{name}</span>
            <span aria-hidden="true">
              <i
                style={{
                  marginLeft: `${from * 100}%`,
                  width: `${size * 100}%`,
                }}
              />
            </span>
            <span>{ms(latency)}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function Services({ incident }: Of) {
  const rows = services(incident);
  const unwell = rows.filter((row) => row.tone !== "good").length;
  return (
    <Panel
      name="services"
      title="Services"
      aside={
        <span className="aside">
          {unwell > 0 ? `${unwell} of 5 need a look` : "all 5 healthy"}
        </span>
      }
    >
      <table>
        <thead className="sr-only">
          <tr>
            <th scope="col">Service</th>
            <th scope="col">Status</th>
            <th scope="col">Latency</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ name, tone, label, latency }) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              <td>
                <span className="state" data-tone={tone}>
                  {label}
                </span>
              </td>
              <td>{ms(latency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

function Audit({ incident }: Of) {
  return (
    <Panel name="audit" title="Audit log">
      <ol className="entries">
        {incident.audit.map(({ id, at, who, did }) => (
          <li key={id}>
            <p>
              <b>{who}</b> {did}
            </p>
            <Clock at={at} />
          </li>
        ))}
      </ol>
    </Panel>
  );
}

function Uptime({ incident }: Of) {
  return (
    <Panel
      name="uptime"
      title="Uptime"
      aside={
        <span className="aside">{uptime(incident).toFixed(2)}% in 90 days</span>
      }
    >
      <div className="checks" aria-hidden="true">
        {incident.checks.map((check, index) => (
          <i key={index} data-is={check} />
        ))}
      </div>
      <footer>
        <span>22 minutes ago</span>
        <span>now</span>
      </footer>
    </Panel>
  );
}
