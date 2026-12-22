"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { SendDecision } from "../core/approval";
import type { Decision } from "../core/run-events";
import {
  RunController,
  type RunSnapshot,
  type SubscribeToRun,
  type TraceEntry,
} from "../core/run-controller";
import type { RunState } from "../core/run-state";

export type UseAgentRunOptions = {
  /** Which run to follow. */
  runId: string;
  /** Opens the event stream. A new function is used from the next connection. */
  subscribe: SubscribeToRun;
  /** Sends a decision to your server. It rejects when the server did not take it. */
  sendDecision?: SendDecision;
  /** A stored state of this run, to resume from. */
  initialState?: RunState;
  /** The first wait before connecting again, 500 at first. It doubles each time. */
  retryDelayMs?: number;
  /** The longest wait, 15000 unless you set it. */
  maxRetryDelayMs?: number;
  /** How long to wait for a missing event before asking again. 3000 unless set. */
  gapTimeoutMs?: number;
  /** Called with every event that arrives and what became of it, for a log. */
  onTrace?: (entry: TraceEntry) => void;
};

export type AgentRun = RunSnapshot & {
  decide: (callId: string, decision: Decision, reason?: string) => void;
  /** Connects now instead of waiting for the next try. */
  reconnect: () => void;
};

/** Follows one run. See `RunController` for how it recovers. */
export function useAgentRun(options: UseAgentRunOptions): AgentRun {
  const { runId, subscribe, sendDecision } = options;
  // A new run gets a new controller. The other options are read once per run.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const controller = useMemo(() => new RunController(options), [runId]);

  useEffect(() => {
    controller.setCallbacks(subscribe, sendDecision);
  }, [controller, subscribe, sendDecision]);

  useEffect(() => {
    controller.start();
    return controller.stop;
  }, [controller]);

  const snapshot = useSyncExternalStore(
    controller.subscribe,
    controller.getSnapshot,
    controller.getSnapshot,
  );
  return {
    ...snapshot,
    decide: controller.decide,
    reconnect: controller.reconnect,
  };
}
