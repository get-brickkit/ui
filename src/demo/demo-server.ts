import type { SubscribeToRun } from "~registry/core/run-controller";
import type { SendDecision } from "~registry/core/approval";
import type {
  Decision,
  RunEvent,
  RunEventBody,
} from "~registry/core/run-events";
import type { JsonValue } from "~registry/core/format";

type Client = Parameters<SubscribeToRun>[0] & { delivered: RunEvent[] };
type Verdict = {
  decision: Decision | "expired";
  by: string;
  reason?: string;
};

const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms));

/**
 * A stand-in for an agent server. It keeps its own event log and goes on while
 * nobody listens, as a real one does, and its network can be made to misbehave.
 */
export class DemoServer {
  readonly runId: string;
  readonly #log: RunEvent[] = [];
  readonly #clients = new Set<Client>();
  #downUntil = 0;
  #duplicate = false;
  #shuffle = false;
  #failNext = false;
  #failCurrent: (() => void) | null = null;
  #pending: { callId: string; settle: (verdict: Verdict) => void } | null =
    null;
  #stopped = false;
  /** Shifts the time of events that happened before the page opened. */
  #clock: (() => number) | null = null;

  constructor(runId: string) {
    this.runId = runId;
    void this.#play();
  }

  stop() {
    this.#stopped = true;
    this.#clients.clear();
  }

  // What a browser can ask for

  readonly subscribe: SubscribeToRun = (args) => {
    const client: Client = { ...args, delivered: [] };
    const timer = setTimeout(() => {
      if (Date.now() < this.#downUntil) {
        args.onError(new Error("The network is down."));
        return;
      }
      args.onOpen();
      for (const event of this.#log) {
        if (event.seq > args.afterSeq) this.#deliver(client, event);
      }
      this.#clients.add(client);
    }, 250);
    return () => {
      clearTimeout(timer);
      this.#clients.delete(client);
    };
  };

  readonly sendDecision: SendDecision = async ({
    callId,
    decision,
    reason,
  }) => {
    await sleep(700);
    if (Date.now() < this.#downUntil) throw new Error("The network is down.");
    this.#settle(callId, { decision, reason, by: "you" });
  };

  // What the buttons do

  dropConnection() {
    this.#downUntil = Date.now() + 4000;
    for (const client of this.#clients) {
      this.#clients.delete(client);
      client.onError(new Error("The connection was reset."));
    }
  }

  setDuplicate(on: boolean) {
    this.#duplicate = on;
  }

  setShuffle(on: boolean) {
    this.#shuffle = on;
    if (on) return;
    for (const client of this.#clients) this.#flush(client);
  }

  failAttempt() {
    if (this.#failCurrent) this.#failCurrent();
    else this.#failNext = true;
  }

  approveFromAnotherTab(): boolean {
    if (!this.#pending) return false;
    this.#settle(this.#pending.callId, { decision: "approved", by: "Dana" });
    return true;
  }

  // The run

  #emit(body: RunEventBody) {
    if (this.#stopped) return;
    const event: RunEvent = {
      seq: this.#log.length + 1,
      at: this.#clock?.() ?? Date.now(),
      ...body,
    };
    this.#log.push(event);
    for (const client of this.#clients) this.#deliver(client, event);
  }

  #deliver(client: Client, event: RunEvent) {
    // Every event goes over the wire as text, like it would for real.
    const copy = () => JSON.parse(JSON.stringify(event)) as RunEvent;
    if (this.#shuffle) {
      client.delivered.push(copy());
      if (client.delivered.length >= 4) this.#flush(client);
      else setTimeout(() => this.#flush(client), 600);
      return;
    }
    client.onEvent(copy());
    if (this.#duplicate) client.onEvent(copy());
  }

  /** Hands over what was kept back, last one first. */
  #flush(client: Client) {
    const batch = client.delivered.splice(0).reverse();
    for (const event of batch) {
      client.onEvent(event);
      if (this.#duplicate) client.onEvent(event);
    }
  }

  #settle(callId: string, verdict: Verdict) {
    if (this.#pending?.callId === callId) this.#pending.settle(verdict);
  }

  async #say(messageId: string, text: string, pace = 45) {
    for (const delta of text.match(/\S+\s*/g) ?? []) {
      this.#emit({ type: "text.delta", messageId, delta });
      if (pace > 0) await sleep(pace);
    }
  }

  async #writeInput(callId: string, input: JsonValue, pace = 60) {
    const text = JSON.stringify(input);
    for (let at = 0; at < text.length; at += 9) {
      const delta = text.slice(at, at + 9);
      this.#emit({ type: "tool.input.delta", callId, delta });
      if (pace > 0) await sleep(pace);
    }
    this.#emit({ type: "tool.input.completed", callId, input });
  }

  async #attempt(callId: string, ms: number, output: JsonValue) {
    for (let attempt = 1; ; attempt++) {
      this.#emit({ type: "tool.attempt.started", callId, attempt });
      const failed =
        this.#failNext ||
        (await new Promise<boolean>((done) => {
          const timer = setTimeout(() => done(false), ms);
          this.#failCurrent = () => {
            clearTimeout(timer);
            done(true);
          };
        }));
      this.#failCurrent = null;
      if (this.#failNext) await sleep(900);
      this.#failNext = false;
      if (!failed) {
        this.#emit({ type: "tool.attempt.succeeded", callId, attempt, output });
        return;
      }
      const wait = 3000 * attempt;
      this.#emit({
        type: "tool.attempt.failed",
        callId,
        attempt,
        error: "503 Service Unavailable from deploys.internal",
        retryAt: Date.now() + wait,
      });
      await sleep(wait);
    }
  }

  async #approval(
    callId: string,
    details: { summary: string; ms: number },
  ): Promise<Verdict> {
    const verdict = await new Promise<Verdict>((settle) => {
      this.#pending = { callId, settle };
      this.#emit({
        type: "approval.requested",
        callId,
        summary: details.summary,
        risk: "high",
        expiresAt: Date.now() + details.ms,
      });
      setTimeout(() => settle({ decision: "expired", by: "" }), details.ms);
    });
    this.#pending = null;
    if (verdict.decision === "expired") {
      this.#emit({ type: "approval.expired", callId });
    } else {
      const { decision, by: decidedBy, reason } = verdict;
      this.#emit({
        type: "approval.resolved",
        callId,
        decision,
        decidedBy,
        ...(reason ? { reason } : {}),
      });
    }
    return verdict;
  }

  async #play() {
    this.#before(16_000);
    await this.#say("m2", STORY.plan);
    this.#emit({
      type: "tool.started",
      callId: "rollback",
      name: "deploys.rollback",
      title: "Roll back checkout to 8c1d2e0",
      messageId: "m2",
    });
    await this.#writeInput("rollback", STORY.rollback);
    const verdict = await this.#approval("rollback", {
      summary: STORY.summary,
      ms: 180_000,
    });
    if (verdict.decision !== "approved") {
      await sleep(500);
      await this.#say(
        "m3",
        verdict.decision === "denied" ? STORY.denied : STORY.expired,
      );
      this.#emit({ type: "run.finished" });
      return;
    }
    await sleep(400);
    await this.#attempt("rollback", 6000, STORY.rolledBack);
    await this.#say("m4", STORY.check);
    this.#emit({
      type: "tool.started",
      callId: "health",
      name: "metrics.query",
      title: "Check the checkout error rate",
      messageId: "m4",
    });
    await this.#writeInput("health", STORY.healthQuery);
    await this.#attempt("health", 5000, STORY.healthy);
    await this.#say("m5", STORY.done);
    this.#emit({ type: "run.finished" });
  }

  /** The part of the run that was over when the page opened. */
  #before(ago: number) {
    let at = Date.now() - ago;
    const pass = (ms: number) => (at += ms);
    this.#clock = () => at;
    this.#emit({ type: "run.started", title: "Checkout errors after deploy" });
    pass(400);
    for (const delta of STORY.start.match(/\S+\s*/g) ?? []) {
      this.#emit({ type: "text.delta", messageId: "m1", delta });
      pass(90);
    }
    const quick = (
      callId: string,
      name: string,
      title: string,
      input: JsonValue,
      ms: number,
      output: JsonValue,
    ) => {
      this.#emit({
        type: "tool.started",
        callId,
        name,
        title,
        messageId: "m1",
      });
      pass(700);
      this.#emit({ type: "tool.input.completed", callId, input });
      this.#emit({ type: "tool.attempt.started", callId, attempt: 1 });
      pass(ms);
      this.#emit({
        type: "tool.attempt.succeeded",
        callId,
        attempt: 1,
        output,
      });
      pass(200);
    };
    quick(
      "logs",
      "logs.search",
      "Search the checkout logs",
      { service: "checkout", level: "error", since: "15m" },
      4300,
      STORY.logs,
    );
    quick(
      "deploys",
      "deploys.list",
      "List recent deploys",
      { service: "checkout", limit: 3 },
      2100,
      STORY.deploys,
    );
    this.#clock = null;
  }
}

const STORY = {
  start:
    "Errors on checkout went from 0.2% to 14% nine minutes ago. I will read the logs and look for a deploy at that time.",
  logs: [
    '14:02:11 error checkout "PAYMENT_REGION is not set" request=9f31',
    '14:02:11 error checkout "PAYMENT_REGION is not set" request=9f34',
    '14:02:12 error checkout "PAYMENT_REGION is not set" request=9f3a',
    "1,204 more lines match",
  ].join("\n"),
  deploys: [
    { version: "4f2a91c", at: "14:01", by: "ci" },
    { version: "8c1d2e0", at: "09:36", by: "ci" },
    { version: "77b0a4d", at: "yesterday", by: "ci" },
  ],
  plan: "Deploy 4f2a91c reads PAYMENT_REGION, and production does not have it. The version before it, 8c1d2e0, had no errors. I need your approval to roll back.",
  rollback: {
    service: "checkout",
    environment: "production",
    from: "4f2a91c",
    to: "8c1d2e0",
    strategy: "rolling",
  },
  summary:
    "Replaces 4f2a91c with 8c1d2e0 on all 12 production instances, two at a time.",
  rolledBack: { replaced: 12, version: "8c1d2e0", failed: 0 },
  check: "The rollback is done. I will check that the errors stopped.",
  healthQuery: { query: "rate(errors)", service: "checkout", window: "2m" },
  healthy: { errorRate: 0.0021, requests: 8412 },
  done: "Checkout is back to 0.2% errors on 8c1d2e0. Set PAYMENT_REGION in production before you deploy 4f2a91c again.",
  denied:
    "I left 4f2a91c in place. Setting PAYMENT_REGION in production would also stop the errors.",
  expired:
    "Nobody answered in time, so I did not roll back. The errors are still there.",
} satisfies Record<string, JsonValue>;
