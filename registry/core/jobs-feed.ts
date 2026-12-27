import type {
  FailedGroup,
  Job,
  JobAction,
  JobCounts,
  JobQueue,
  Schedule,
} from "./jobs";

export type JobsSnapshot = {
  /** When this was up to date. */
  readonly now: number;
  /** When the connection was lost, or null while it is there. */
  readonly disconnectedAt: number | null;
  readonly queues: readonly JobQueue[];
  /** The jobs that are loaded. There can be many more. The ones that wait are in the order that they run in. */
  readonly jobs: readonly Job[];
  /** How many jobs there are of each state, also those that are not loaded. */
  readonly counts: JobCounts;
  /** The same for each queue, by its name. */
  readonly queueCounts: Readonly<Record<string, JobCounts>>;
  readonly failures: readonly FailedGroup[];
  readonly schedules: readonly Schedule[];
};

/** What somebody asks for. The answer is the next snapshot. */
export type JobsRequest =
  | { readonly type: "queue"; readonly name: string; readonly paused: boolean }
  | { readonly type: "job"; readonly id: string; readonly action: JobAction }
  | { readonly type: "failed"; readonly reason: string }
  | {
      readonly type: "schedule";
      readonly id: string;
      /** The missed run to make up for, or null for one more. */
      readonly missedAt: number | null;
    };
/** One name for each thing somebody can ask for, so nobody asks twice. */
export const requestKey = (request: JobsRequest): string =>
  request.type === "queue"
    ? `queue ${request.name}`
    : request.type === "failed"
      ? `failed ${request.reason}`
      : request.type === "job"
        ? `job ${request.action} ${request.id}`
        : `schedule ${request.id}`;
/** What was asked for of one type, without the type. */
export const askedOf = (
  asked: readonly string[],
  type: JobsRequest["type"],
): string[] =>
  asked.flatMap((key) =>
    key.startsWith(`${type} `) ? [key.slice(type.length + 1)] : [],
  );

/** What somebody asked for this job, until the server has answered. */
export const askedAction = (
  asked: readonly string[],
  id: string,
): JobAction | null =>
  (["stop", "now", "again"] as const).find((action) =>
    asked.includes(requestKey({ type: "job", id, action })),
  ) ?? null;

export type JobsFeed = {
  /** What to draw before the first jobs are here, and on a server. */
  readonly first: JobsSnapshot;
  /** What there is now. The same object until something changes. */
  readonly get: () => JobsSnapshot;
  /** Calls `listener` on every change, until the returned function runs. */
  readonly subscribe: (listener: () => void) => () => void;
  /** How long one bar of a queue's history is, in milliseconds. */
  readonly stepMs: number;
  /**
   * Asks the server, and ends when it has answered and `get` has the result.
   * It throws when the server says no, or when nobody knows.
   */
  readonly ask: (request: JobsRequest) => Promise<void>;
};
