/*
 * The story the home page tells: a bad deploy ships, checkout fails, somebody
 * approves the rollback, it recovers, and it starts again. State in, state out.
 * Its clock and its chance are part of the state, so the server and the browser
 * draw the same wall and a test can replay it.
 */

/** What one tick stands for. The wall runs at 24 times speed. */
export const TICK_SECONDS = 10;
export const TICK_MS = 420;

export const STABLE = "8c1d2e0";
export const BROKEN = "4f2a91c";
export const INSTANCES = 12;
export const JOBS = 120;
/** Points in the error chart: 12 minutes. */
export const POINTS = 72;
const CHECKS = 44;
const LOG_LINES = 60;

const ASK_FOR = 60;
/** Dana looks before the request expires. */
const DANA_AFTER = 50;
const ASK_AGAIN_AFTER = 14;

export type Phase = "healthy" | "deploying" | "asking" | "denied" | "rolling";
export type Level = "debug" | "info" | "warn" | "error";
export type Health = "ok" | "slow" | "down";
export type LogLine = {
  id: number;
  at: number;
  level: Level;
  service: string;
  text: string;
};
export type AuditEntry = { id: number; at: number; who: string; did: string };

export type Incident = {
  phase: Phase;
  /** Ticks since the phase began. */
  since: number;
  /** Seconds since midnight. */
  time: number;
  /** Requests to checkout that fail, in percent. The last one is now. */
  errors: number[];
  /** Where in `errors` a deploy went out. */
  deploys: number[];
  /** Milliseconds, 95th percentile. */
  latency: number;
  /** Instances on the broken version. */
  updated: number;
  jobs: { running: number; waiting: number; failed: number };
  checks: Health[];
  logs: LogLine[];
  audit: AuditEntry[];
  decidedBy: string;
  nextId: number;
  seed: number;
};

/** A number from 0 up to 1, and the seed for the next one (mulberry32). */
function roll(seed: number): [value: number, next: number] {
  const next = (seed + 0x6d2b79f5) | 0;
  let mixed = Math.imul(next ^ (next >>> 15), 1 | next);
  mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
  return [((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296, next];
}

type Draft = Incident & { chance: () => number };
type Line = (n: (from: number, to: number) => number) => {
  level: Level;
  service: string;
  text: string;
};

const count = (value: number) => value.toLocaleString("en");
const line =
  (level: Level, service: string, text: (...n: Parameters<Line>) => string) =>
  (...n: Parameters<Line>) => ({ level, service, text: text(...n) });

const CALM: Line[] = [
  line("info", "checkout", (n) => `POST /orders 201 in ${n(118, 196)}ms`),
  line(
    "info",
    "payments",
    (n) => `charge captured for order ${n(58201, 58259)}`,
  ),
  line(
    "info",
    "search",
    (n) => `index refreshed, ${count(n(1180, 1260))} documents`,
  ),
  line(
    "info",
    "checkout",
    (n) => `cart ${n(9900, 9989)} priced in ${n(24, 41)}ms`,
  ),
  line("debug", "auth", (n) => `session renewed for user ${n(4400, 4480)}`),
  line("info", "worker", (n) => `send-receipt finished in ${n(71, 98)}ms`),
  line("warn", "search", (n) => `slow query, ${n(380, 460)}ms`),
];
const FAILING: Line[] = [
  line("error", "checkout", () => "PAYMENT_REGION is not set"),
  line(
    "error",
    "checkout",
    (n) => `POST /orders 500 in ${count(n(1090, 1290))}ms`,
  ),
  line(
    "warn",
    "payments",
    (n) => `retry ${n(2, 4)} of 5 for order ${n(58260, 58299)}`,
  ),
  line("error", "checkout", () => "TypeError: region is undefined"),
  line(
    "info",
    "search",
    (n) => `index refreshed, ${count(n(1180, 1260))} documents`,
  ),
];

const toward = (from: number, to: number, share: number) =>
  from + (to - from) * share;

function log(draft: Draft, entry: Omit<LogLine, "id" | "at">, at = draft.time) {
  draft.logs = [...draft.logs, { id: draft.nextId++, at, ...entry }].slice(
    -LOG_LINES,
  );
}

/** A line of ordinary traffic, and never the same text twice in a row. */
function traffic(draft: Draft, lines: Line[], at: number) {
  const n = (from: number, to: number) =>
    from + Math.floor(draft.chance() * (to - from + 1));
  const before = draft.logs.at(-1)?.text;
  const first = n(0, lines.length - 1);
  const entry = lines[first]!(n);
  log(
    draft,
    entry.text === before ? lines[(first + 1) % lines.length]!(n) : entry,
    at,
  );
}

function record(draft: Draft, who: string, did: string) {
  draft.audit = [
    { id: draft.nextId++, at: draft.time, who, did },
    ...draft.audit,
  ].slice(0, 4);
}

function enter(draft: Draft, phase: Phase) {
  draft.phase = phase;
  draft.since = 0;
}

/** Runs a change on a copy. Lists are replaced, never written to. */
function change(state: Incident, apply: (draft: Draft) => void): Incident {
  let seed = state.seed;
  const draft: Draft = {
    ...state,
    chance: () => {
      const [value, next] = roll(seed);
      seed = next;
      return value;
    },
  };
  apply(draft);
  const { chance: _, ...next } = draft;
  return { ...next, seed };
}

function shipIn(draft: Draft) {
  if (draft.phase !== "healthy") return;
  draft.updated = 0;
  draft.deploys = [...draft.deploys, POINTS - 1];
  record(draft, "Priya", `deployed ${BROKEN} to production`);
  log(draft, {
    level: "info",
    service: "deploy",
    text: `rolling out ${BROKEN}, two at a time`,
  });
  enter(draft, "deploying");
}

function decideIn(draft: Draft, approve: boolean, who: string) {
  if (draft.phase !== "asking") return;
  draft.decidedBy = who;
  if (approve) {
    record(draft, who, `approved the rollback to ${STABLE}`);
    log(draft, {
      level: "info",
      service: "deploy",
      text: `rolling back to ${STABLE}, two at a time`,
    });
    enter(draft, "rolling");
  } else {
    record(draft, who, "denied the rollback");
    log(draft, {
      level: "warn",
      service: "deploy",
      text: "rollback denied, asking again soon",
    });
    enter(draft, "denied");
  }
}

/** Sends the bad deploy out. Only a healthy production takes one. */
export const ship = (state: Incident) => change(state, shipIn);

/** Answers the request for a rollback. Without a request nothing changes. */
export const decide = (state: Incident, approve: boolean, who = "You") =>
  change(state, (draft) => decideIn(draft, approve, who));

/** Moves the incident on by one tick. */
export const tick = (state: Incident) =>
  change(state, (draft) => {
    const { chance } = draft;
    const logged = draft.logs;
    const jobs = { ...draft.jobs };
    let errors = draft.errors.at(-1)!;
    draft.time = (draft.time + TICK_SECONDS) % 86_400;
    draft.since++;
    draft.deploys = draft.deploys.map((at) => at - 1).filter((at) => at >= 0);

    switch (draft.phase) {
      case "healthy":
        errors = toward(errors, 0.2, 0.2) + chance() * 0.05;
        draft.latency = toward(draft.latency, 180, 0.2) + chance() * 8;
        if (draft.since > 26) shipIn(draft);
        break;
      case "deploying":
        if (draft.since % 4 === 0) {
          draft.updated = Math.min(INSTANCES, draft.updated + 2);
        }
        errors = toward(errors, draft.updated, 0.22) + chance() * 0.6;
        draft.latency = toward(draft.latency, 180 + draft.updated * 80, 0.2);
        if (draft.since > 27) {
          log(draft, {
            level: "error",
            service: "alerts",
            text: "checkout error rate is over 5%",
          });
          enter(draft, "asking");
        }
        break;
      case "asking":
      case "denied":
        errors = toward(errors, 13.4, 0.2) + chance() * 0.9 - 0.4;
        draft.latency = toward(draft.latency, 1210, 0.2) + chance() * 30;
        if (draft.since % 4 === 0) jobs.failed = Math.min(19, jobs.failed + 1);
        if (draft.phase === "denied") {
          if (draft.since > ASK_AGAIN_AFTER) enter(draft, "asking");
        } else if (draft.since > DANA_AFTER) {
          decideIn(draft, true, "Dana");
        }
        break;
      case "rolling":
        if (draft.since % 4 === 0) {
          draft.updated = Math.max(0, draft.updated - 2);
        }
        errors = toward(errors, draft.updated, 0.24);
        draft.latency = toward(draft.latency, 180 + draft.updated * 80, 0.24);
        if (draft.since % 3 === 0) jobs.failed = Math.max(2, jobs.failed - 2);
        if (draft.since > 28) {
          jobs.failed = 2;
          log(draft, {
            level: "info",
            service: "alerts",
            text: "checkout has recovered",
          });
          enter(draft, "healthy");
        }
        break;
    }

    errors = Math.max(0.12, errors);
    draft.errors = [...draft.errors.slice(1), errors];
    const failing = errors > 5;
    // One line at most, so the times of the lines never go backwards.
    if (draft.logs === logged && (failing || draft.since % 2 === 1)) {
      traffic(
        draft,
        failing ? FAILING : CALM,
        draft.time - Math.floor(chance() * TICK_SECONDS),
      );
    }
    if (draft.time % (3 * TICK_SECONDS) === 0) {
      draft.checks = [
        ...draft.checks.slice(1),
        errors > 8 ? "down" : errors > 2.5 ? "slow" : "ok",
      ];
    }
    jobs.running = Math.max(
      4,
      Math.min(24, jobs.running + Math.floor(chance() * 5) - 2),
    );
    jobs.waiting = Math.round(toward(jobs.waiting, failing ? 86 : 36, 0.1));
    draft.jobs = jobs;
  });

/** A healthy production with some history, at three in the morning. */
export function start(seed: number): Incident {
  const at = (hour: number, minute: number, second: number) =>
    (hour * 60 + minute) * 60 + second;
  let state: Incident = {
    phase: "healthy",
    since: 0,
    time: at(3, 0, 0),
    errors: Array.from({ length: POINTS }, () => 0.25),
    deploys: [],
    latency: 184,
    updated: 0,
    jobs: { running: 14, waiting: 38, failed: 2 },
    checks: Array.from({ length: CHECKS }, (): Health => "ok"),
    logs: [],
    audit: [
      {
        id: 0,
        at: at(2, 51, 7),
        who: "Dana",
        did: "changed the rate limit to 200",
      },
      { id: 1, at: at(2, 38, 42), who: "Marco", did: "requeued 12 receipts" },
      {
        id: 2,
        at: at(2, 16, 29),
        who: "Priya",
        did: "rotated the search API key",
      },
      {
        id: 3,
        at: at(1, 55, 3),
        who: "Marco",
        did: "paused the nightly export",
      },
    ],
    decidedBy: "Dana",
    nextId: 4,
    seed,
  };
  // Long enough to fill the chart and the logs with real history.
  for (let index = 0; index < POINTS; index++) {
    state = { ...tick(state), phase: "healthy", since: index % 2 };
  }
  return { ...state, since: 14 };
}

// What the panels show

export type Tone = "good" | "waiting" | "bad";

export const errorRate = (state: Incident) => state.errors.at(-1)!;
export const isFailing = (state: Incident) => errorRate(state) > 5;

/** What the numbers say, whatever the deploy is doing. */
export const errorTone = (state: Incident): Tone =>
  isFailing(state) ? "bad" : errorRate(state) > 1.5 ? "waiting" : "good";

export const PHASES: Record<Phase, { label: string; tone: Tone }> = {
  healthy: { label: "Healthy", tone: "good" },
  deploying: { label: "Deploying", tone: "waiting" },
  asking: { label: "Failing", tone: "bad" },
  denied: { label: "Failing", tone: "bad" },
  rolling: { label: "Rolling back", tone: "waiting" },
};

export const clockText = (seconds: number) =>
  [seconds / 3600, (seconds / 60) % 60, seconds % 60]
    .map((part) => String(Math.floor(part)).padStart(2, "0"))
    .join(":");

/** Time left to decide, as minutes and seconds. */
export function timeLeft(state: Incident) {
  const left = Math.max(0, ASK_FOR - state.since) * TICK_SECONDS;
  return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
}

/** The share of 90 days that was up. Each failed check costs a little. */
export const uptime = (state: Incident) =>
  99.98 - state.checks.filter((check) => check === "down").length * 0.03;

export type Service = {
  name: string;
  tone: Tone;
  label: string;
  latency: number;
};

export function services(state: Incident): Service[] {
  const rows: Array<[string, Tone, number]> = [
    ["checkout", errorTone(state), Math.round(state.latency)],
    errorRate(state) > 8
      ? ["payments", "waiting", 640]
      : ["payments", "good", 96],
    ["search", "good", 212],
    ["auth", "good", 38],
    ["worker", state.jobs.failed > 10 ? "waiting" : "good", 88],
  ];
  const labels = { good: "Healthy", waiting: "Slow", bad: "Failing" };
  return rows.map(([name, tone, latency]) => ({
    name,
    tone,
    label: labels[tone],
    latency,
  }));
}

/** One request. `from` and `size` are shares of it. */
export type Span = {
  name: string;
  from: number;
  size: number;
  latency: number;
  failed: boolean;
};

export function trace(state: Incident): Span[] {
  const failed = isFailing(state);
  const strain = Math.min(1, errorRate(state) / 13);
  const rows: Array<[string, number, number, boolean]> = [
    ["checkout", 0, 1, failed],
    ["auth", 0.02, 0.1, false],
    ["price cart", 0.13, 0.12, false],
    ["payments", 0.26, 0.2 + strain * 0.44, failed],
    ["insert order", 0.5 + strain * 0.42, 0.16 - strain * 0.1, false],
  ];
  return rows.map(([name, from, size, bad]) => ({
    name,
    from,
    size,
    failed: bad,
    latency: Math.round(state.latency * size),
  }));
}
