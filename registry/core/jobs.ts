import {
  clipText,
  formatClock,
  formatCount,
  formatElapsed,
  formatLatency,
  formatMoment,
  plural,
  PREVIEW_CHARS,
  revealHidden,
  uniqueById,
  type JsonValue,
} from "./format";
import { readList, type Reading } from "./long-list";
import type { Tone } from "./tone";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
const YEAR = 365 * DAY;

/** In the order that the list counts them. */
export const JOB_STATES = [
  "running",
  "stalled",
  "retrying",
  "waiting",
  "failed",
  "done",
  "stopped",
] as const;
export type JobState = (typeof JOB_STATES)[number];
export const JOB_LABEL: Record<JobState, string> = {
  running: "Running",
  stalled: "Stalled",
  retrying: "Trying again",
  waiting: "Waiting",
  failed: "Failed",
  done: "Done",
  stopped: "Stopped",
};
export const JOB_TONE: Record<JobState, Tone> = {
  running: "running",
  stalled: "waiting",
  retrying: "waiting",
  waiting: "muted",
  failed: "bad",
  done: "good",
  stopped: "muted",
};

export type JobTry = {
  /** Epoch milliseconds. */
  startedAt: number;
  /** Null while it runs. For a lost one, when its worker was last heard. */
  endedAt: number | null;
  worker?: string;
  /** Why it did not work. */
  error?: string;
  /** Its worker stopped answering, so nobody knows how far it came. */
  lost?: boolean;
};

export type Job = {
  id: string;
  /** What it does: `send-receipt`. */
  name: string;
  queue: string;
  state: JobState;
  /** When it was put in the queue. Epoch milliseconds. */
  addedAt: number;
  /** Every try, oldest first. */
  tries: readonly JobTry[];
  /** After this many tries it fails for good. */
  maxTries?: number;
  /** When it is tried again, or when another worker takes a stalled one over. */
  nextAt?: number;
  /** How much of it is done, from 0 to 1. */
  progress?: number;
  /** What it was given. */
  data?: Readonly<Record<string, JsonValue>>;
};

export type JobQueue = {
  name: string;
  /** How many jobs wait for their turn. */
  waiting: number;
  /** When the one that waits longest was added, or null when none waits. */
  oldestAt: number | null;
  running: number;
  /** How many can run at a time. */
  size?: number;
  failed: number;
  /** Who paused it and when, or null while it goes on. */
  paused: { at: number; by?: string } | null;
  /** How many waited, oldest first, one for each `stepMs`. */
  history: readonly number[];
};

/** Jobs that failed for the same reason. `groupFailures` makes them. */
export type FailedGroup = {
  reason: string;
  count: number;
  /** When the first and the last of them failed. */
  firstAt: number;
  lastAt: number;
  /** Trying again cannot help, such as for an order that is gone. */
  hopeless?: boolean;
  /** How it went for the jobs of this group that ran again. */
  rerun?: { total: number; worked: number; failed: number } | null;
};

export type ScheduledRun = {
  /** When it was due. Epoch milliseconds. */
  at: number;
  /** `missed` never started. `skipped` was left out, because the one before still ran. */
  state: "done" | "failed" | "missed" | "skipped" | "running";
  durationMs?: number;
  /** More about it, such as why it failed. */
  note?: string;
};
export type Schedule = {
  id: string;
  name: string;
  /** When it runs, in words: `Every day at 02:00`. */
  every: string;
  /** Null when it is switched off. */
  nextAt: number | null;
  /** The last runs, oldest first. */
  runs: readonly ScheduledRun[];
};

/** A length of time in whole words: `42 seconds`, `6 minutes`, `2 days`. */
export function lastsText(ms: number): string {
  const safe = Math.max(SECOND, ms);
  if (safe < MINUTE) return plural(Math.floor(safe / SECOND), "second");
  if (safe < HOUR) return plural(Math.floor(safe / MINUTE), "minute");
  if (safe < 2 * DAY) return plural(Math.floor(safe / HOUR), "hour");
  if (safe < 2 * YEAR) return plural(Math.floor(safe / DAY), "day");
  return plural(Math.floor(safe / YEAR), "year");
}
/** Time that passes, short enough for a number in a row. */
export const passedText = (ms: number): string =>
  ms >= 2 * DAY ? lastsText(ms) : formatElapsed(ms);

const agoText = (ms: number): string =>
  ms < SECOND ? "just now" : `${passedText(ms)} ago`;
/** With the year, unless it is the one of `near`. Only call it in the browser. */
function dateText(at: number, near: number): string {
  const text = formatMoment(at, 2 * DAY);
  const year = new Date(at).getFullYear();
  return year === new Date(near).getFullYear()
    ? text
    : text.replace(",", ` ${year},`);
}
/** A server without a time writes zero, and 1970 is never meant. */
const isTime = (at: number | null): at is number => at !== null && at > 0;

/** A text from outside for one line. */
function line(whole: string): string {
  const { text, hidden } = clipText(revealHidden(whole), 500);
  return hidden > 0 ? `${text}…` : text;
}
const isLive = ({ state }: Job) => state === "running" || state === "stalled";
const lastTry = ({ tries }: Job) => tries.at(-1);
const worker = (each: JobTry | undefined) =>
  each?.worker ? line(each.worker) : "a worker";
/** The same, to begin a sentence. */
const itsWorker = (each: JobTry | undefined) =>
  each?.worker ? line(each.worker) : "Its worker";
/** Without a full stop at its end, because a sentence goes on after it. */
const reasonOf = (each: JobTry | undefined) =>
  line(each?.error ?? "").replace(/[\s.]+$/, "") || "It did not say why";
/** `in 42s`, or nothing until the browser knows the time. */
const inTime = (at: number | undefined, now: number | null) =>
  at === undefined || now === null
    ? "soon"
    : `in ${passedText(Math.max(0, at - now))}`;
const isDue = ({ nextAt }: Job, now: number | null) =>
  nextAt !== undefined && now !== null && nextAt <= now;
/** It ran more than once although nothing failed. */
const ranTwice = ({ tries }: Job) =>
  tries.slice(0, -1).some(({ lost }) => lost);
const timesText = (count: number) =>
  count === 2 ? "twice" : `${formatCount(count)} times`;

/** What a job says under its name. What can be long is last, where a line is cut. */
export function jobText(job: Job, now: number | null): string {
  const last = lastTry(job);
  const count = job.tries.length;
  switch (job.state) {
    case "waiting":
      return now === null || !isTime(job.addedAt)
        ? "Waits for its turn"
        : `Waits for ${passedText(now - job.addedAt)}`;
    case "running": {
      const says = [
        count > 1 ? `try ${count}` : null,
        job.progress === undefined ? null : progressText(job.progress),
        `on ${worker(last)}`,
      ]
        .filter(Boolean)
        .join(", ");
      return says.charAt(0).toUpperCase() + says.slice(1);
    }
    case "retrying":
      return `${
        isDue(job, now)
          ? "Next in line"
          : `Try ${count + 1} ${inTime(job.nextAt, now)}`
      }. ${reasonOf(last)}`;
    case "stalled":
      return `Another worker takes over ${
        isDue(job, now) ? "now" : inTime(job.nextAt, now)
      }. ${itsWorker(last)} stopped answering`;
    case "failed":
      return `${
        count > 1
          ? `Gave up after ${formatCount(count)} tries`
          : "Not tried again"
      }. ${reasonOf(last)}`;
    case "done":
      return ranTwice(job)
        ? `Ran ${timesText(count)}, after a worker went away`
        : count > 1
          ? `Worked on try ${count}`
          : `On ${worker(last)}`;
    case "stopped":
      return "Somebody stopped it";
  }
}
/** Never 100% while it still runs. */
const progressText = (progress: number) =>
  `${Math.min(99, Math.max(0, Math.floor(progress * 100 + 1e-9)))}% done`;

/** How long the last try took, or has taken so far. */
export function tookText(job: Job, now: number | null): string {
  const last = lastTry(job);
  if (!last || !(isLive(job) || job.state === "done")) return "";
  if (job.state === "done") {
    return last.endedAt === null
      ? ""
      : formatLatency(last.endedAt - last.startedAt);
  }
  const until = last.endedAt ?? now;
  return until === null ? "" : passedText(until - last.startedAt);
}

/** What to do with a job. The server decides if it can. */
export type JobAction = "stop" | "now" | "again";
export const ACTION_LABEL: Record<JobAction, string> = {
  stop: "Stop it",
  now: "Try now",
  again: "Run again",
};
export const ASKED = "Asked";
const ACTIONS: Record<JobState, readonly JobAction[]> = {
  running: ["stop"],
  stalled: [],
  retrying: ["stop", "now"],
  waiting: ["stop"],
  failed: ["again"],
  done: [],
  stopped: ["again"],
};
export const actionsOf = ({ state }: Job) => ACTIONS[state];

/** The heading of an open job, and the sentence under it. */
export function jobHeading(
  job: Job,
  now: number | null,
  /** How many jobs of its queue come first. */
  ahead: number | null,
): { title: string; text: string } {
  const last = lastTry(job);
  const count = job.tries.length;
  const twice = `nobody knows how far the ${count > 2 ? "lost" : "first"} one came`;
  switch (job.state) {
    case "waiting":
      return {
        title: "Waiting for its turn",
        text:
          ahead === null
            ? `It waits in ${line(job.queue)}.`
            : `${plural(ahead, "job")} in ${line(job.queue)} ${ahead === 1 ? "comes" : "come"} first.`,
      };
    case "running":
      return {
        title: count > 1 ? `Try ${count} is running` : "Running",
        text: `${itsWorker(last)} started it${
          now === null || !last ? "" : ` ${agoText(now - last.startedAt)}`
        }.${ranTwice(job) ? ` It may run twice: ${twice}.` : ""}`,
      };
    case "retrying":
      return {
        title: isDue(job, now)
          ? "Next in line"
          : `Try ${count + 1} ${inTime(job.nextAt, now)}`,
        text: `${reasonOf(last)}.${
          job.maxTries
            ? ` It gives up after ${plural(job.maxTries, "try", "tries")}.`
            : ""
        }`,
      };
    case "stalled":
      return {
        title: "Nobody works on it now",
        text: `${itsWorker(last)} stopped answering, and may have finished before that. ${
          isDue(job, now)
            ? "Another worker takes it over now."
            : `Another worker takes it over ${inTime(job.nextAt, now)}.`
        }`,
      };
    case "failed":
      return {
        title: "Failed",
        text: `${reasonOf(last)}. ${
          count > 1
            ? `It gave up after ${formatCount(count)} tries.`
            : "It was not tried again."
        }`,
      };
    case "done": {
      const took = tookText(job, now);
      return {
        title: "Done",
        text: ranTwice(job)
          ? `It ran ${timesText(count)}, because a worker went away: ${twice}.`
          : `${took ? `It took ${took}` : "Nobody knows how long it took"}${count > 1 ? `, on try ${count}` : ""}.`,
      };
    }
    case "stopped":
      return {
        title: "Stopped",
        text: "Somebody stopped it. It does not run again by itself.",
      };
  }
}

export type TryRow = {
  key: string;
  label: string;
  title: string;
  note: string;
  kind: "work" | "failed" | "waiting";
  /** Its place on the line of time, in percent. */
  start: number;
  size: number;
  took: string;
};

/** So few tries are in the page at first, because a job can have thousands. */
export const TRIES_AT_ONCE = 10;

/**
 * The tries of a job and the time between them, on one line of time. `limit` is
 * how many of the last tries to show.
 */
export function tryRows(
  job: Job,
  now: number | null,
  limit: number,
): { rows: TryRow[]; earlier: number } {
  const earlier = Math.max(0, job.tries.length - limit);
  const tries = job.tries.slice(earlier);
  const first = tries[0];
  if (!first) return { rows: [], earlier };
  const live = isLive(job);
  const last = tries.length - 1;
  const endOf = (each: JobTry) =>
    Math.max(each.startedAt, each.endedAt ?? now ?? each.startedAt);
  const from = first.startedAt;
  const lastEnd = endOf(tries[last]!);
  const next =
    job.state === "retrying" || job.state === "stalled"
      ? Math.max(job.nextAt ?? 0, now ?? 0, lastEnd)
      : null;
  // While it runs, the line is half as long again each time it is full, so the
  // bars do not shrink all the time.
  let span = Math.max(1, (next ?? lastEnd) - from);
  if (live && next === null) {
    const needed = span;
    for (span = 4 * SECOND; span < needed;) span *= 1.5;
  }
  const place = (start: number, end: number) => ({
    start: ((start - from) / span) * 100,
    size: (Math.max(0, end - start) / span) * 100,
  });
  const rows = tries.flatMap((each, index): TryRow[] => {
    const number = earlier + index + 1;
    const isLast = index === last;
    const end = endOf(each);
    const isLost = each.lost === true;
    // A server can leave the reason out.
    const bad =
      each.error !== undefined ||
      (isLast && (job.state === "failed" || job.state === "retrying"));
    const isSame =
      index > 0 &&
      each.error !== undefined &&
      tries[index - 1]!.error === each.error;
    const row: TryRow = {
      key: `try ${number}`,
      label: `Try ${number}`,
      title: isLost
        ? "Lost"
        : bad
          ? "Did not work"
          : each.endedAt === null
            ? "Running"
            : isLast && job.state === "done"
              ? "Worked"
              : // It ended without a reason, and it was not the end of the job.
                "Stopped",
      note: isLost
        ? `${itsWorker(each)} stopped answering. It may have finished.`
        : bad
          ? `${isSame ? "The same error" : reasonOf(each)}, on ${isSame && each.worker && each.worker === tries[index - 1]!.worker ? "the same worker" : worker(each)}`
          : `on ${worker(each)}`,
      kind: isLost || bad ? "failed" : "work",
      ...place(each.startedAt, end),
      took:
        each.endedAt === null
          ? now === null
            ? ""
            : passedText(end - each.startedAt)
          : formatLatency(end - each.startedAt),
    };
    const until = tries[index + 1]?.startedAt ?? (isLast ? next : null);
    if (until === null || until - end < 300) return [row];
    const passed = isLast ? Math.min(until, Math.max(end, now ?? end)) : until;
    return [
      row,
      {
        key: `wait ${number}`,
        label: "Wait",
        title: "",
        note: isLost
          ? "until another worker takes over"
          : isLast && now !== null && until > now
            ? `${passedText(until - now)} left`
            : "before the next try",
        kind: "waiting",
        ...place(end, passed),
        took: isLast && now === null ? "" : passedText(passed - end),
      },
    ];
  });
  return { rows, earlier };
}

/** What a job was given, and where it is. Only a browser knows the time zone. */
export function jobFacts(
  job: Job,
  now: number | null,
  inBrowser: boolean,
): Array<{ name: string; value: string }> {
  const { addedAt } = job;
  const at = inBrowser
    ? now !== null && now - addedAt > DAY
      ? dateText(addedAt, now)
      : formatClock(addedAt)
    : null;
  const ago = now === null ? null : agoText(now - addedAt);
  return [
    { name: "job", value: line(job.name) },
    { name: "id", value: line(job.id) },
    { name: "queue", value: line(job.queue) },
    {
      name: "added",
      value: isTime(addedAt)
        ? [at, ago].filter(Boolean).join(", ")
        : "not known",
    },
    ...Object.entries(job.data ?? {}).map(([name, value]) => ({
      name: line(name),
      value: line(typeof value === "string" ? value : JSON.stringify(value)),
    })),
  ];
}

// The list

const searched = new WeakMap<Job, string>();
function searchText(job: Job): string {
  let text = searched.get(job);
  if (text === undefined) {
    text = [
      job.id,
      job.name,
      job.queue,
      ...job.tries.flatMap(({ worker: by, error }) => [by ?? "", error ?? ""]),
      JSON.stringify(job.data ?? {}),
      // As it is shown, without the marks that JSON puts before a quote.
      ...Object.values(job.data ?? {}).filter(
        (value) => typeof value === "string",
      ),
    ]
      .join("\n")
      .toLowerCase();
    searched.set(job, text);
  }
  return text;
}
/** Why a job failed, as the groups have it. */
const failureOf = (job: Job): string => lastTry(job)?.error ?? "";
/** The jobs of a queue that have every word of a search somewhere. */
export function findJobs(
  jobs: readonly Job[],
  search: string,
  queue: string | null,
  /** Only the ones that failed for exactly this reason. */
  reason: string | null = null,
  /** The open job stays, also when it does not fit any more. */
  openId: string | null = null,
): Job[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  return uniqueById(jobs).filter(
    (job) =>
      job.id === openId ||
      ((queue === null || job.queue === queue) &&
        (reason === null ||
          (job.state === "failed" && failureOf(job) === reason)) &&
        words.every((word) => searchText(job).includes(word))),
  );
}

export type JobCounts = Readonly<Record<JobState, number>>;
export function countJobs(jobs: readonly Job[]): JobCounts {
  const counts = Object.fromEntries(
    JOB_STATES.map((state) => [state, 0]),
  ) as Record<JobState, number>;
  for (const { state } of uniqueById(jobs)) counts[state]++;
  return counts;
}

const BY: Partial<Record<JobState, (job: Job) => number>> = {
  // They are passed in the order that they run in, which only the server knows.
  waiting: () => 0,
  retrying: ({ nextAt }) => nextAt ?? 0,
};
/**
 * The jobs of a state, the ones that come next first. Without a state, all that
 * have started, the latest first. A new try does not move a job.
 */
export function sortJobs(jobs: readonly Job[], state: JobState | null): Job[] {
  const by =
    (state && BY[state]) ??
    (({ tries, addedAt }: Job) => -(tries[0]?.startedAt ?? addedAt));
  return uniqueById(jobs)
    .filter((job) =>
      state === null ? job.tries.length > 0 : job.state === state,
    )
    .toSorted((a, b) => by(a) - by(b));
}
export const ORDER_TEXT = (state: JobState | null): string =>
  state === "waiting"
    ? "The next one first"
    : state === "retrying"
      ? "The soonest first"
      : "The latest start first";

/** What the list holds on to while somebody reads it. */
export type HeldJobs = {
  readonly list: readonly string[];
  readonly state: JobState | null;
  readonly search: string;
  readonly queue: string | null;
  readonly reason: string | null;
  /** Another list was asked for, and no job has gone from it or come to it yet. */
  readonly awaits?: boolean | undefined;
};
export const isSameList = (a: HeldJobs, b: HeldJobs): boolean =>
  a.state === b.state &&
  a.search === b.search &&
  a.queue === b.queue &&
  a.reason === b.reason;

/**
 * The jobs in the order that somebody reads them, each as it is now, and how
 * many came since. A job that changed its state stays where it is.
 */
export function heldJobs(
  jobs: readonly Job[],
  sorted: readonly Job[],
  held: readonly string[] | null,
): { shown: readonly Job[]; fresh: number } {
  if (held === null) return { shown: sorted, fresh: 0 };
  const byId = new Map(jobs.map((job) => [job.id, job]));
  const known = new Set(held);
  return {
    shown: held.flatMap((id) => byId.get(id) ?? []),
    fresh: sorted.filter(({ id }) => !known.has(id)).length,
  };
}

const hasAll = (list: readonly string[], ids: readonly string[]): boolean => {
  const all = new Set(list);
  return ids.every((id) => all.has(id));
};

/**
 * Holds on to the order while somebody reads. When a server does the search, its
 * answer comes after the words, and is let in once. A list without jobs has nothing to
 * hold, but the pointer can be over it still when the next ones come.
 */
export function readJobs(
  reading: Reading<HeldJobs>,
  latest: HeldJobs,
  jobs: readonly Job[],
  openId: string | null,
): Reading<HeldJobs> {
  const { held } = reading;
  if (latest.list.length === 0 && !(held && isSameList(held, latest))) {
    return held === null ? reading : { ...reading, held: null };
  }
  // A job can be gone from the feed, or hidden by a state, and is not open then.
  const isSame = held !== null && isSameList(held, latest);
  if (isSame && held.awaits) {
    const { list } = latest;
    if (list.length !== held.list.length || !hasAll(list, held.list)) {
      return readJobs({ ...reading, held: latest }, latest, jobs, openId);
    }
  }
  const { list } = isSame ? held : latest;
  const isOpen =
    openId !== null &&
    list.includes(openId) &&
    jobs.some(({ id }) => id === openId);
  const awaits = held !== null && !isSame && hasAll(latest.list, held.list);
  return readList(
    reading,
    awaits ? { ...latest, awaits } : latest,
    isSameList,
    isOpen,
  );
}

/** How many jobs of its queue run before this one. */
export function jobsAhead(jobs: readonly Job[], job: Job): number {
  const waiting = jobs.filter(
    ({ state, queue }) => state === "waiting" && queue === job.queue,
  );
  return Math.max(
    0,
    waiting.findIndex(({ id }) => id === job.id),
  );
}

/** The last "Show more" goes away, so the first of what it showed takes the focus. */
export function walkMore(
  root: HTMLElement,
  atOnce: number,
  of = "h3",
): () => void {
  const listen = (event: MouseEvent) => {
    const more = event
      .composedPath()
      .find(
        (each): each is HTMLElement =>
          each instanceof HTMLElement && each.hasAttribute("data-more"),
      );
    if (!more) return;
    requestAnimationFrame(() => {
      if (more.isConnected) return;
      const all = root.querySelectorAll<HTMLElement>(of);
      const first = all[Math.floor((all.length - 1) / atOnce) * atOnce];
      (first?.querySelector("button") ?? first)?.focus({ preventScroll: true });
    });
  };
  root.addEventListener("click", listen);
  return () => root.removeEventListener("click", listen);
}

/** Rows put in the page at a time. */
export const JOBS_AT_ONCE = 20;

/** The keys of the list: up and down through the jobs, and Escape to close. */
function stepJobs(root: HTMLElement, event: KeyboardEvent): void {
  const { key, altKey, ctrlKey, metaKey, shiftKey, target } = event;
  if (altKey || ctrlKey || metaKey || shiftKey || event.defaultPrevented) {
    return;
  }
  const rows = [...root.querySelectorAll<HTMLElement>("[data-job]")];
  const search = root.querySelector<HTMLInputElement>("input");
  if (key === "Escape") {
    const open = rows.find(
      (each) => each.getAttribute("aria-expanded") === "true",
    );
    if (!open) return;
    event.preventDefault();
    open.click();
    // Somebody in the search stays there.
    if (target !== search) open.focus();
    return;
  }
  const by = { ArrowDown: 1, ArrowUp: -1 }[key];
  if (by === undefined) return;
  const at = rows.indexOf(target as HTMLElement);
  const to =
    target === search
      ? by > 0
        ? rows[0]
        : undefined
      : at < 0
        ? undefined
        : (rows[at + by] ?? (by < 0 ? search : undefined));
  if (!to) return;
  event.preventDefault();
  to.focus();
}
/** Listens to the keys, and keeps the focus when a button goes away with what it was for. */
export function walkJobs(root: HTMLElement): () => void {
  const listen = (event: KeyboardEvent) => stepJobs(root, event);
  const stay = ({ target }: MouseEvent) =>
    setTimeout(() => {
      const isGone = target instanceof Element && !target.isConnected;
      if (isGone && document.activeElement === document.body) {
        root.focus({ preventScroll: true });
      }
    }, 50);
  // A row that is taken away does not always say that it lost the focus.
  let focused: Element | null = null;
  const enter = ({ target }: FocusEvent) => {
    focused = target as Element;
  };
  const rows = new MutationObserver(() => {
    if (!focused || focused.isConnected) return;
    focused = null;
    if (root.contains(document.activeElement)) return;
    root.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
  });
  rows.observe(root, { childList: true, subtree: true });
  root.addEventListener("focusin", enter);
  root.addEventListener("keydown", listen);
  root.addEventListener("click", stay);
  return () => {
    rows.disconnect();
    root.removeEventListener("focusin", enter);
    root.removeEventListener("keydown", listen);
    root.removeEventListener("click", stay);
  };
}

// Queues

/** A queue whose oldest job waits longer than this is behind. */
export const LATE_MS = 30 * SECOND;
/** How far back to look for whether a queue gets longer. */
const TREND = 3;

const waitedFor = ({ oldestAt }: JobQueue, now: number | null) =>
  !isTime(oldestAt) || now === null ? 0 : Math.max(0, now - oldestAt);
/** How many jobs more there are for each step. Below zero it gets shorter. */
const growth = ({ history }: JobQueue): number => {
  const steps = Math.min(TREND, history.length - 1);
  return steps < 1 ? 0 : (history.at(-1)! - history.at(-1 - steps)!) / steps;
};
const isLate = (queue: JobQueue, now: number | null) =>
  !queue.paused && waitedFor(queue, now) > LATE_MS;

export function queueText(
  queue: JobQueue,
  now: number | null,
): { text: string; late: boolean } {
  const { paused } = queue;
  if (paused) {
    // A name can be long, so it is last.
    const since = now === null ? "" : ` ${lastsText(now - paused.at)} ago`;
    const by = paused.by ? ` by ${line(paused.by)}` : "";
    return { text: `Paused${since}${by}`, late: true };
  }
  if (isLate(queue, now)) {
    const change = growth(queue);
    const text =
      queue.running === 0
        ? "Nobody works on it"
        : change < 0
          ? "Catches up"
          : change > 0
            ? "Falls behind"
            : "Does not catch up";
    return { text, late: true };
  }
  return {
    text: queue.waiting + queue.running > 0 ? "Keeps up" : "Nothing to do",
    late: false,
  };
}
export const oldestText = (queue: JobQueue, now: number | null): string =>
  isTime(queue.oldestAt)
    ? now === null
      ? ""
      : passedText(waitedFor(queue, now))
    : queue.waiting > 0
      ? "not known"
      : "none";

/** A name up to this long is cut at its end only, if at all. */
const SHORT_NAME = 20;
/**
 * A name in two parts, to cut it in the middle. The names of queues often differ
 * only at their end. Other scripts change their letters when they are cut.
 */
export function nameParts(name: string): [start: string, end: string] {
  if (name.length <= SHORT_NAME || !/^[\x20-\x7e]+$/.test(name)) {
    return [name, ""];
  }
  // From where a word begins, when one does in the last few letters.
  const word = /[-_:./\\ ][^]{3,14}$/.exec(name)?.index ?? name.length - 10;
  return [name.slice(0, word), name.slice(word)];
}
/** Queues put in the page at a time. */
export const QUEUES_AT_ONCE = 50;

/** `1,204`, and `1.2M` where the whole number has no room. */
export const shortCount = (count: number): string =>
  count < 100_000
    ? formatCount(count)
    : count.toLocaleString("en", {
        notation: "compact",
        maximumFractionDigits: 1,
      });

/** From this many bars on, there is no room between them. */
export const DENSE_BARS = 90;
/** The height of each bar, in percent. A few jobs do not look like many. */
const LEAST_TOP = 12;
export function historyBars(history: readonly number[]): number[] {
  const top = Math.max(LEAST_TOP, ...history);
  return history.map((count) =>
    count <= 0 ? 0 : Math.max(6, (count / top) * 100),
  );
}
export const historyText = ({ history }: JobQueue): string =>
  history.length === 0
    ? "Nothing recorded"
    : `Waiting: ${formatCount(history[0]!)} at first, ${formatCount(Math.max(...history))} at most, ${formatCount(history.at(-1)!)} now`;

/** As much of a reason as a headline has room for. */
function headlineOf(reason: string): string {
  const { text, hidden } = clipText(line(reason), 100);
  return `${text.replace(/[\s.]+$/, "")}${hidden > 0 ? "…" : ""}`;
}

export type Headline = {
  title: string;
  text: string;
  /** What a screen reader says when it changes. It leaves out what the clock moves. */
  said: string;
};
/** A long one is written smaller, so two lines of it have the room of one. */
export const isLongTitle = (title: string): boolean => title.length > 32;
/** One sentence for all of it, and the one that follows. */
export function jobsHeadline(
  {
    queues,
    jobs,
    failures,
    stepMs,
    disconnectedAt = null,
  }: {
    queues: readonly JobQueue[];
    jobs: readonly Job[];
    failures: readonly FailedGroup[];
    /** How long one bar of a queue's history is, in milliseconds. */
    stepMs: number;
    /** When the connection was lost, or null while it is there. */
    disconnectedAt?: number | null;
  },
  now: number | null,
): Headline {
  if (disconnectedAt !== null) {
    const ago =
      now === null ? "a moment" : lastsText(Math.max(0, now - disconnectedAt));
    return {
      title: "We lost the connection",
      said: "We lost the connection",
      text: `This is how it was ${ago} ago. The jobs do not need this page, so they should go on. The buttons work again once we are back.`,
    };
  }
  const stalled = uniqueById(jobs).filter(({ state }) => state === "stalled");
  if (stalled.length > 0) {
    const workers = new Set(stalled.map((job) => itsWorker(lastTry(job))));
    const one = stalled.length === 1;
    const next = Math.min(...stalled.map(({ nextAt }) => nextAt ?? Infinity));
    const when =
      now === null || next === Infinity || next <= now
        ? "soon"
        : `in ${lastsText(next - now)}`;
    const title =
      workers.size === 1
        ? `${[...workers][0]!.replace(/^Its worker$/, "A worker")} stopped answering`
        : `${formatCount(workers.size)} workers stopped answering`;
    return {
      title,
      said: title,
      text: `${plural(stalled.length, "job")} stalled. Another worker takes ${one ? "it" : "them"} over ${when}, so ${one ? "it" : "they"} may run twice.`,
    };
  }
  const late = queues
    .filter((queue) => isLate(queue, now))
    .toSorted((a, b) => waitedFor(b, now) - waitedFor(a, now));
  const worst = late[0];
  if (worst) {
    const name = line(worst.name);
    const change = growth(worst);
    const more =
      late.length > 1
        ? ` ${plural(late.length - 1, "other queue is", "other queues are")} late, too.`
        : "";
    if (change < 0 && worst.running > 0) {
      const left = (worst.waiting / -change) * stepMs;
      return {
        title: `${name} is catching up`,
        said: `${name} is catching up`,
        text: `${plural(worst.waiting, "job")} left. At this speed that takes about ${lastsText(left)}.${more}`,
      };
    }
    const why = failures
      .filter(({ lastAt }) => now !== null && now - lastAt < MINUTE)
      .toSorted((a, b) => b.lastAt - a.lastAt)[0];
    const last = why ? headlineOf(why.reason) : "";
    return {
      said: `${name} is behind`,
      title: `${name} is ${lastsText(waitedFor(worst, now))} behind`,
      text: `${plural(worst.waiting, "job waits", "jobs wait")}${worst.running === 0 ? ", and nobody works on them" : change > 0 ? ", and more come in than go out" : ""}.${more}${last ? ` The last one that failed says: ${last}.` : ""}`,
    };
  }
  if (queues.length === 0) {
    return {
      title: "No queues yet",
      said: "No queues yet",
      text: "Once a queue has jobs, it shows up here.",
    };
  }
  const failed = failures.reduce((sum, { count }) => sum + count, 0);
  const paused = queues.filter((queue) => queue.paused);
  const some =
    paused.length === 1
      ? `${line(paused[0]!.name)} is paused`
      : `${plural(paused.length, "queue")} are paused`;
  const title =
    paused.length === 0
      ? "Every queue keeps up"
      : paused.length === queues.length
        ? "Every queue is paused"
        : some;
  return {
    title,
    said: title,
    text: [
      paused.length === 0
        ? null
        : paused.length === queues.length
          ? "Nothing is lost, and nothing starts."
          : "The others keep up.",
      failed > 0 ? `${plural(failed, "job")} failed.` : "Nothing failed.",
    ]
      .filter(Boolean)
      .join(" "),
  };
}

// Failures

/** One group for each reason, the largest first. */
export function groupFailures(jobs: readonly Job[]): FailedGroup[] {
  const groups = new Map<string, FailedGroup>();
  for (const job of uniqueById(jobs)) {
    if (job.state !== "failed") continue;
    const last = lastTry(job);
    const reason = failureOf(job);
    const at = last?.endedAt ?? job.addedAt;
    const group = groups.get(reason);
    groups.set(reason, {
      reason,
      count: (group?.count ?? 0) + 1,
      firstAt: Math.min(group?.firstAt ?? at, at),
      lastAt: Math.max(group?.lastAt ?? at, at),
    });
  }
  return [...groups.values()].toSorted((a, b) => b.count - a.count);
}

export function reasonText(
  { reason }: Pick<FailedGroup, "reason">,
  /** Somebody asked for all of it. */
  isWhole = false,
): string {
  if (isWhole) return revealHidden(reason);
  const { text, hidden } = clipText(revealHidden(reason), PREVIEW_CHARS);
  if (hidden > 0) return `${text}… and ${plural(hidden, "more character")}`;
  return text || "No reason given";
}
/** Reasons put in the page at a time. */
export const REASONS_AT_ONCE = 6;
/** The button to read all of a reason goes away, so its heading takes the focus. */
export function walkReasons(root: HTMLElement): () => void {
  const stop = walkMore(root, REASONS_AT_ONCE);
  const listen = (event: MouseEvent) => {
    // The button can be gone by now, and the event still knows where it was.
    const path = event
      .composedPath()
      .filter((each) => each instanceof HTMLElement);
    if (!path.some((each) => each.hasAttribute("data-whole"))) return;
    const group = path.find((each) => each.tagName === "LI");
    group?.querySelector("h3")?.focus({ preventScroll: true });
  };
  root.addEventListener("click", listen);
  return () => {
    stop();
    root.removeEventListener("click", listen);
  };
}

/** A reason that is too long for a heading, so all of it is one press away. */
export const isLongReason = (group: FailedGroup): boolean =>
  reasonText(group).length > 110;
/** The last one is so recent that running them again may fail as well. */
export const stillFails = (
  { count, lastAt }: FailedGroup,
  now: number | null,
): boolean => count > 0 && now !== null && now - lastAt < MINUTE;

/** What a group says. Only a browser knows the time zone. */
export function groupText(
  group: FailedGroup,
  now: number | null,
  inBrowser: boolean,
): string {
  const { rerun, hopeless, count, firstAt, lastAt } = group;
  const said: string[] = [];
  if (rerun) {
    const left = Math.max(0, rerun.total - rerun.worked - rerun.failed);
    said.push(
      `${plural(rerun.total, "job")} ran again: ${[
        `${formatCount(rerun.worked)} worked`,
        rerun.failed > 0 ? `${formatCount(rerun.failed)} failed again` : null,
        left > 0 ? `${formatCount(left)} still to come` : null,
      ]
        .filter(Boolean)
        .join(", ")}.`,
    );
  } else if (hopeless) {
    said.push("Running these again will not help.");
  } else if (inBrowser && now !== null) {
    said.push(
      `The first one failed at ${now - firstAt > DAY ? dateText(firstAt, now) : formatClock(firstAt).slice(0, 5)}.`,
    );
  }
  if (stillFails(group, now)) {
    said.push(
      `It still happens, ${count > 1 || rerun ? "the last time " : ""}${agoText(now! - lastAt)}.`,
    );
  }
  return said.join(" ");
}
export const againText = ({ count }: FailedGroup): string =>
  count === 1 ? "Run it again" : `Run all ${formatCount(count)} again`;
export const lookText = ({ count }: FailedGroup): string =>
  count === 1 ? "Look at it" : "Look at them";

// Schedule

const RUN_TEXT: Record<ScheduledRun["state"], string> = {
  done: "worked",
  failed: "failed",
  missed: "never started",
  skipped: "left out, the one before still ran",
  running: "running now",
};
/** What one run says. The time is for the browser only. */
export function runText(
  { runs }: Schedule,
  index: number,
  inBrowser: boolean,
): string {
  const run = runs[index]!;
  const span = runs.at(-1)!.at - runs[0]!.at;
  const at = !inBrowser
    ? `Run ${index + 1}`
    : span >= DAY
      ? dateText(run.at, runs.at(-1)!.at)
      : formatClock(run.at).slice(0, 5);
  const took =
    run.state === "done" && run.durationMs !== undefined
      ? ` in ${formatLatency(run.durationMs)}`
      : "";
  const note = run.note ? `. ${line(run.note)}` : "";
  return `${at}: ${RUN_TEXT[run.state]}${took}${note}`;
}

/** An older run that never started is a box like the others, and no news. */
const NEWS = 7;
/** The last run that never started, and that nothing made up for. */
export const missedRun = ({ runs }: Schedule): ScheduledRun | null =>
  runs.slice(-NEWS).findLast(({ state }) => state === "missed") ?? null;

export function scheduleText(
  schedule: Schedule,
  inBrowser: boolean,
): { text: string; tone: Tone } {
  const { runs, every } = schedule;
  const ok = runs.findLastIndex(
    ({ state }) => state === "done" || state === "missed",
  );
  const failed = runs
    .slice(ok + 1)
    .filter(({ state }) => state === "failed").length;
  if (failed > 0) {
    return {
      text:
        failed === 1
          ? "The last one failed"
          : `The last ${formatCount(failed)} failed`,
      tone: "bad",
    };
  }
  const missed = missedRun(schedule);
  if (!missed) return { text: line(every), tone: "muted" };
  const when = inBrowser ? ` on ${dateText(missed.at, runs.at(-1)!.at)}` : "";
  return { text: `Never started${when}`, tone: "waiting" };
}
/** It should have started a while ago, so what starts it may be gone. */
export const isOverdue = ({ nextAt }: Schedule, now: number | null): boolean =>
  nextAt !== null && now !== null && now - nextAt >= MINUTE;
export function nextText(schedule: Schedule, now: number | null): string {
  const { nextAt } = schedule;
  if (nextAt === null) return "Switched off";
  if (now === null) return "";
  if (isOverdue(schedule, now)) return `${passedText(now - nextAt)} late`;
  return nextAt <= now ? "now" : `in ${passedText(nextAt - now)}`;
}
/** Schedules put in the page at a time. */
export const SCHEDULES_AT_ONCE = 20;

/** The run that a key goes to, or null for a key that does not move. */
export function runForKey(
  key: string,
  at: number,
  count: number,
): number | null {
  const to = new Map([
    ["ArrowLeft", at - 1],
    ["ArrowDown", at - 1],
    ["ArrowRight", at + 1],
    ["ArrowUp", at + 1],
    ["PageDown", at - 5],
    ["PageUp", at + 5],
    ["Home", 0],
    ["End", count - 1],
  ]).get(key);
  return to === undefined ? null : Math.min(count - 1, Math.max(0, to));
}
/** The run under a pointer, from the box of all of them. */
export const runAt = (
  box: { left: number; width: number },
  x: number,
  count: number,
): number =>
  Math.min(
    count - 1,
    Math.max(0, Math.floor(((x - box.left) / box.width) * count)),
  );
/** So few runs are not drawn over all of the width. The pointer counts on it. */
export const runsWidth = (count: number): string => `${count * 2.25}rem`;
/** Only the last runs have room. */
export const RUNS_SHOWN = 30;
/** Names a run by its time, and by its place among the runs of that time. */
export function runKey(runs: readonly ScheduledRun[], index: number): string {
  const at = runs[index]?.at;
  const nth = runs.slice(0, index).filter((each) => each.at === at).length;
  return `${at} ${nth}`;
}
