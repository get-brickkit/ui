import {
  ApprovalSubmitter,
  type SendDecision,
  type Submission,
} from "./approval";
import { errorMessage } from "./format";
import type { Decision, RunEvent } from "./run-events";
import { emptyRun, isRunOver, reduceRun, type RunState } from "./run-state";
import type { Tone } from "./tone";

/**
 * Opens a stream of a run's events that come after `afterSeq`, and returns a
 * function that closes it. Call `onOpen` when the transport has connected; the
 * first event counts as open too.
 */
export type SubscribeToRun = (args: {
  runId: string;
  afterSeq: number;
  onEvent: (event: RunEvent) => void;
  onError: (error: unknown) => void;
  onClose: () => void;
  onOpen: () => void;
}) => () => void;

export type Connection =
  | { status: "connecting" }
  | { status: "live" }
  | {
      status: "reconnecting";
      /** `gap`: an event never arrived, so the stream is opened again. */
      reason: "error" | "closed" | "gap";
      message: string | null;
      /** How many times in a row, starting at 1. */
      attempt: number;
      /** Epoch milliseconds of the next try, or null while it is trying. */
      retryAt: number | null;
    }
  | { status: "closed" };

export type RunSnapshot = {
  run: RunState;
  connection: Connection;
  /** This browser's decisions, by call id. */
  submissions: Readonly<Record<string, Submission>>;
};

export type RunControllerOptions = {
  runId: string;
  subscribe: SubscribeToRun;
  sendDecision?: SendDecision | undefined;
  /** A stored state of this run. One of another run is ignored. */
  initialState?: RunState | undefined;
  /** The first wait before connecting again. It doubles each time. */
  retryDelayMs?: number | undefined;
  maxRetryDelayMs?: number | undefined;
  /** How long to wait for a missing event before asking for it again. */
  gapTimeoutMs?: number | undefined;
  /** 0 to 1, for tests. Spreads clients that were cut off together. */
  random?: (() => number) | undefined;
};

/**
 * Keeps one run up to date: connects, applies events, and after a drop, an
 * error or a missing event connects again from the last event it applied.
 */
export class RunController {
  readonly #options: RunControllerOptions;
  readonly #listeners = new Set<() => void>();
  readonly #submitter: ApprovalSubmitter;
  #subscribeToRun: SubscribeToRun;
  #snapshot: RunSnapshot;
  #running = false;
  /** Closes the open stream. Null while there is none. */
  #close: (() => void) | null = null;
  #retryTimer: ReturnType<typeof setTimeout> | undefined;
  #gapTimer: ReturnType<typeof setTimeout> | undefined;
  #failures = 0;

  constructor(options: RunControllerOptions) {
    this.#options = options;
    this.#subscribeToRun = options.subscribe;
    const { runId, initialState } = options;
    const run = initialState?.runId === runId ? initialState : emptyRun(runId);
    this.#submitter = new ApprovalSubmitter(
      options.sendDecision ?? missingSender,
    );
    this.#snapshot = {
      run,
      connection: { status: isRunOver(run) ? "closed" : "connecting" },
      submissions: this.#submitter.getSnapshot(),
    };
    this.#submitter.subscribe(() =>
      this.#set({ submissions: this.#submitter.getSnapshot() }),
    );
  }

  readonly getSnapshot = (): RunSnapshot => this.#snapshot;

  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  /** Uses new callbacks from now on. The open stream stays as it is. */
  setCallbacks(
    subscribe: SubscribeToRun,
    sendDecision: SendDecision | undefined,
  ): void {
    this.#subscribeToRun = subscribe;
    this.#submitter.setSend(sendDecision ?? missingSender);
  }

  readonly decide = (
    callId: string,
    decision: Decision,
    reason?: string,
  ): void => this.#submitter.submit(callId, decision, reason);

  /**
   * Starts listening. The stream opens a moment later, so a start, stop and
   * start in the same tick (React's StrictMode) opens one stream, not two.
   */
  readonly start = (): void => {
    if (this.#running) return;
    this.#running = true;
    queueMicrotask(() => {
      if (this.#running && !this.#close && this.#retryTimer === undefined) {
        this.#connect();
      }
    });
  };

  readonly stop = (): void => {
    this.#running = false;
    this.#disconnect();
  };

  /** Connects now instead of waiting for the next try. */
  readonly reconnect = (): void => {
    if (!this.#running) return;
    this.#disconnect();
    this.#connect();
  };

  #connect(): void {
    if (isRunOver(this.#snapshot.run)) {
      this.#set({ connection: { status: "closed" } });
      return;
    }
    const { run, connection } = this.#snapshot;
    const fromSeq = run.lastSeq;
    const openedAt = Date.now();
    let current = true;
    let close: (() => void) | undefined;

    this.#set({
      connection:
        connection.status === "reconnecting"
          ? { ...connection, retryAt: null }
          : { status: "connecting" },
    });

    const shut = () => {
      if (!current) return;
      current = false;
      this.#close = null;
      close?.();
    };

    const drop = (
      reason: "error" | "closed" | "gap",
      message: string | null,
    ) => {
      if (!current) return;
      const max = this.#options.maxRetryDelayMs ?? 15_000;
      // A stream that made progress, or held for a while, was a good one.
      const good =
        this.#snapshot.run.lastSeq > fromSeq || Date.now() - openedAt >= max;
      this.#failures = good ? 1 : this.#failures + 1;
      const base = this.#options.retryDelayMs ?? 500;
      const cap = Math.min(max, base * 2 ** Math.min(this.#failures - 1, 30));
      const random = this.#options.random ?? Math.random;
      const delay = Math.round(cap * (0.5 + random() / 2));
      clearTimeout(this.#gapTimer);
      this.#retryTimer = setTimeout(() => {
        this.#retryTimer = undefined;
        this.#connect();
      }, delay);
      this.#set({
        connection: {
          status: "reconnecting",
          reason,
          message,
          attempt: this.#failures,
          retryAt: Date.now() + delay,
        },
      });
      shut();
    };

    const live = () => {
      if (current && this.#snapshot.connection.status !== "live") {
        this.#set({ connection: { status: "live" } });
      }
    };

    const watchForGap = () => {
      clearTimeout(this.#gapTimer);
      if (this.#snapshot.run.held.length === 0) return;
      this.#gapTimer = setTimeout(
        () =>
          drop(
            "gap",
            `Event ${this.#snapshot.run.lastSeq + 1} did not arrive.`,
          ),
        this.#options.gapTimeoutMs ?? 3000,
      );
    };

    this.#close = shut;
    // A state stored in the middle of a gap still waits for the same event.
    watchForGap();
    try {
      close = this.#subscribeToRun({
        runId: this.#options.runId,
        afterSeq: fromSeq,
        onOpen: live,
        onEvent: (event) => {
          if (!current) return;
          const before = this.#snapshot.run;
          const after = reduceRun(before, event);
          if (isRunOver(after)) {
            clearTimeout(this.#gapTimer);
            this.#set({ run: after, connection: { status: "closed" } });
            shut();
            return;
          }
          if (after !== before) this.#set({ run: after });
          live();
          // The wait starts again only when the run moved on. Otherwise a busy
          // stream would keep a missing event from ever being noticed.
          if (after.lastSeq !== before.lastSeq || before.held.length === 0) {
            watchForGap();
          }
        },
        onError: (error) => drop("error", errorMessage(error)),
        onClose: () => drop("closed", null),
      });
    } catch (error) {
      drop("error", errorMessage(error));
      return;
    }
    // It ended before it returned the function that closes it.
    if (!current) close();
  }

  #disconnect(): void {
    clearTimeout(this.#retryTimer);
    clearTimeout(this.#gapTimer);
    this.#retryTimer = undefined;
    this.#close?.();
  }

  #set(change: Partial<RunSnapshot>): void {
    this.#snapshot = { ...this.#snapshot, ...change };
    for (const listener of this.#listeners) listener();
  }
}

const missingSender: SendDecision = () =>
  Promise.reject(new Error("No sendDecision callback was given."));

export type ConnectionView = {
  label: string;
  tone: Tone;
  /** A sentence when something is wrong, or null. */
  message: string | null;
};

export function connectionView(
  connection: Connection,
  run: RunState,
): ConnectionView {
  const waitingFor =
    run.held.length > 0
      ? `Waiting for event ${run.lastSeq + 1}. ${run.held.length} later ${run.held.length === 1 ? "event is" : "events are"} held back.`
      : null;
  switch (connection.status) {
    case "connecting":
      return { label: "Connecting", tone: "waiting", message: null };
    case "live":
      return waitingFor
        ? { label: "Catching up", tone: "waiting", message: waitingFor }
        : { label: "Live", tone: "good", message: null };
    case "reconnecting":
      return {
        label: "Reconnecting",
        tone: "bad",
        message: [
          "What you see may be out of date.",
          connection.message,
          connection.attempt > 1 ? `Try ${connection.attempt}.` : null,
        ]
          .filter(Boolean)
          .join(" "),
      };
    case "closed":
      return { label: "Closed", tone: "muted", message: null };
  }
}
