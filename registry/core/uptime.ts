import {
  formatClock,
  formatCount,
  formatDuration,
  formatElapsed,
  formatLatency,
  formatMoment,
  plural,
  revealHidden,
  uniqueById,
} from "./format";
import { percentile } from "./series";
import type { Tone } from "./tone";
import { spanText } from "./window";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** What the last check found. */
export type ServiceState = "up" | "slow" | "down";
/** What a screen can say: when the checks stopped, nobody knows. */
export type KnownState = ServiceState | "unknown";

export type UptimeDay = {
  /** When it starts, at midnight in UTC. Epoch milliseconds. */
  at: number;
  /** How much of the day somebody checked. Zero when nobody did. */
  checkedMs: number;
  /** How much of that it was down. */
  downMs: number;
};

export type Service = {
  id: string;
  name: string;
  /** What is checked: `api.shop.dev/orders`. */
  address?: string;
  state: ServiceState;
  /** When that state began. Epoch milliseconds. */
  since: number;
  /** When it was checked last, or null when it never was. */
  checkedAt: number | null;
  /** How often it is checked, in milliseconds. */
  everyMs: number;
  /** How long the last answer took, or null when there was none. */
  durationMs: number | null;
  /** The last days, oldest first. `uptimeDays` makes them. */
  days: readonly UptimeDay[];
};

/** So many checks can be missing before nobody knows any more. */
const MISSED = 3;
/**
 * The state as far as somebody can know it at `now`. A connection that was lost
 * leaves the last state there is, and that one is not true for ever.
 */
export const stateAt = (service: Service, now: number | null): KnownState =>
  service.checkedAt === null ||
  (now !== null && now - service.checkedAt > MISSED * service.everyMs)
    ? "unknown"
    : service.state;

/** What needs somebody comes first. */
const ORDER: readonly KnownState[] = ["down", "unknown", "slow", "up"];
export const sortServices = (
  services: readonly Service[],
  now: number | null,
): Service[] =>
  uniqueById(services).toSorted(
    (a, b) => ORDER.indexOf(stateAt(a, now)) - ORDER.indexOf(stateAt(b, now)),
  );

/** The services in an order that somebody has in front of them, and new ones after. */
export function keepOrder(
  services: readonly Service[],
  ids: readonly string[],
): Service[] {
  const place = new Map(ids.map((id, index) => [id, index]));
  const last = ids.length;
  return services.toSorted(
    (a, b) => (place.get(a.id) ?? last) - (place.get(b.id) ?? last),
  );
}

// Uptime

/** A check that somebody made. */
export type Check = {
  at: number;
  ok: boolean;
  /** How long the answer took, or null when there was none. */
  durationMs: number | null;
};

const inOrder = (checks: readonly Check[]) =>
  checks.toSorted((a, b) => a.at - b.at);

/**
 * The days up to `now` from the checks. Each check stands until the next one.
 * When that one is too late, nobody knows what was in between, and the time is
 * not counted at all.
 */
export function uptimeDays(
  checks: readonly Check[],
  {
    now,
    everyMs,
    count = 90,
  }: { now: number; everyMs: number; count?: number },
): UptimeDay[] {
  const from = Math.floor(now / DAY) * DAY - (count - 1) * DAY;
  const days = Array.from({ length: count }, (_, index) => ({
    at: from + index * DAY,
    checkedMs: 0,
    downMs: 0,
  }));
  const all = inOrder(checks);
  for (const [index, { at, ok }] of all.entries()) {
    const next = all[index + 1]?.at ?? now;
    const until = Math.min(now, next - at > 2 * everyMs ? at + everyMs : next);
    // It can go on over midnight.
    for (let start = Math.max(at, from); start < until;) {
      const day = days[Math.floor((start - from) / DAY)]!;
      const end = Math.min(until, day.at + DAY);
      day.checkedMs += end - start;
      if (!ok) day.downMs += end - start;
      start = end;
    }
  }
  return days;
}

/**
 * `99.94%`, of the time that somebody checked. Null when nobody did. It is
 * rounded down, so one second of downtime is never "100%".
 */
export function uptimeText(days: readonly UptimeDay[]): string | null {
  let checked = 0;
  let down = 0;
  for (const { checkedMs, downMs } of days) {
    checked += checkedMs;
    down += Math.min(downMs, checkedMs);
  }
  if (checked <= 0) return null;
  const up = checked - down;
  if (up > 0 && up / checked < 0.0001) return "<0.01%";
  const hundredths = Math.floor((up * 10_000) / checked);
  return hundredths % 10_000 === 0
    ? `${hundredths / 100}%`
    : `${(hundredths / 100).toFixed(2)}%`;
}

/** `38 minutes`, `1 hour 12 minutes`, for a time that is over. */
export function lengthText(ms: number): string {
  if (ms < MINUTE) return "less than a minute";
  const minutes = Math.floor(ms / MINUTE);
  if (minutes < 60) return plural(minutes, "minute");
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours >= 48) return plural(Math.floor(hours / 24), "day");
  return `${plural(hours, "hour")}${rest ? ` ${plural(rest, "minute")}` : ""}`;
}

/** `29 October`. Days are those of UTC, so everybody sees the same ones. */
export const dayName = (at: number): string =>
  new Date(at).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  });

/** `29 October: down for 38 minutes`. The last day is not over yet. */
export function dayText(day: UptimeDay, isLast: boolean): string {
  const { checkedMs, downMs } = day;
  const says =
    checkedMs <= 0
      ? "not checked"
      : downMs <= 0
        ? "no downtime"
        : downMs >= checkedMs
          ? "down all the time"
          : `down for ${lengthText(downMs)}`;
  const partly = checkedMs > 0 && checkedMs < DAY * 0.9 && !isLast;
  return `${dayName(day.at)}: ${says}${partly ? `, checked for ${lengthText(checkedMs)}` : ""}`;
}

/** From this much downtime on, a day is all red. Less is still easy to see. */
const ALL_RED = 90 * MINUTE;
const LEAST_RED = 0.18;
/** How much of a day is drawn as down, from 0 to 1. Null when nobody checked. */
export const downShare = ({ checkedMs, downMs }: UptimeDay): number | null =>
  checkedMs <= 0
    ? null
    : downMs <= 0
      ? 0
      : Math.max(LEAST_RED, Math.min(1, downMs / ALL_RED));

/** Moves along the days with a key. Null for a key that does not. */
export function dayForKey(key: string, at: number, count: number) {
  const to = new Map([
    ["ArrowLeft", at - 1],
    ["ArrowDown", at - 1],
    ["ArrowRight", at + 1],
    ["ArrowUp", at + 1],
    ["PageDown", at - 7],
    ["PageUp", at + 7],
    ["Home", 0],
    ["End", count - 1],
  ]).get(key);
  return to === undefined ? null : Math.min(count - 1, Math.max(0, to));
}

// The one sentence

const WORDS =
  "no one two three four five six seven eight nine ten eleven twelve".split(
    " ",
  );
const inWords = (count: number) => WORDS[count] ?? formatCount(count);
const begin = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const listed = (names: readonly string[]) =>
  names.length < 2
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

export type Status = {
  readonly tone: Tone;
  readonly headline: string;
  /** What follows it. `since` stands between the two, as the time that has passed. */
  readonly before: string;
  readonly since: number | null;
  readonly after: string;
};

/** Longer names than this do not fit in one large sentence. */
const LONGEST_NAMES = 40;

/**
 * What to say about all the services in one sentence. `now` is null until a
 * browser knows the time.
 */
export function statusOf(
  services: readonly Service[],
  now: number | null,
  /** When the last outage ended, for when there is none. */
  lastOutageAt: number | null = null,
): Status {
  const all = uniqueById(services);
  const name = (service: Service) => revealHidden(service.name);
  const inState = (state: KnownState) =>
    all.filter((service) => stateAt(service, now) === state);
  const nothing = { before: "", since: null, after: "" };
  if (all.length === 0) {
    return {
      ...nothing,
      tone: "muted",
      headline: "Nothing is checked yet",
      after: "Add a service, and it shows up here.",
    };
  }
  const [down, slow, unknown] = [
    inState("down"),
    inState("slow"),
    inState("unknown"),
  ];
  const lastCheck = Math.max(...all.map((each) => each.checkedAt ?? -Infinity));
  if (unknown.length === all.length) {
    return {
      ...nothing,
      tone: "muted",
      headline: "We cannot tell right now",
      ...(Number.isFinite(lastCheck)
        ? { before: "The last check was ", since: lastCheck, after: " ago." }
        : { after: "Nobody has checked yet." }),
    };
  }
  const { length: total } = all;
  const cannotTell =
    unknown.length > 0
      ? `We cannot tell about ${unknown.length > 3 ? `${inWords(unknown.length)} of them` : listed(unknown.map(name))}.`
      : null;

  const trouble = down.length > 0 ? down : slow;
  if (trouble.length > 0) {
    const is = down.length > 0 ? "down" : "slow";
    const names = listed(trouble.map(name));
    const { length: count } = trouble;
    const subject =
      count === total && count > 1
        ? "everything is"
        : count === 1
          ? `${names} is`
          : count === 2 && names.length <= LONGEST_NAMES
            ? `${names} are`
            : `${inWords(count)} services are`;
    const others = total - count - unknown.length;
    const rest =
      is === "slow"
        ? count === 1 && total === 1
          ? "It still answers."
          : unknown.length === 0
            ? `All ${inWords(total)} services answer.`
            : "They still answer."
        : others === 0
          ? null
          : unknown.length > 0
            ? `${begin(inWords(others))} ${others === 1 ? "answers" : "answer"}.`
            : others === 1
              ? "The other service answers."
              : `The other ${inWords(others)} services answer.`;
    const who =
      count > 1 && count < total && !subject.startsWith(names)
        ? `${count > 5 ? `${listed(trouble.slice(0, 4).map(name))} are some of them` : `They are ${names}`}.`
        : null;
    return {
      tone: is === "down" ? "bad" : "waiting",
      headline:
        // A name is written the way its owner writes it.
        count === 1 || subject.startsWith(names)
          ? `${subject} ${is}`
          : begin(`${subject} ${is}`),
      before: "For ",
      since: Math.min(...trouble.map((each) => each.since)),
      after: [".", who, rest, cannotTell].filter(Boolean).join(" ").trim(),
    };
  }
  if (cannotTell) {
    return {
      ...nothing,
      tone: "muted",
      headline: "Everything we can check is up",
      after: cannotTell,
    };
  }
  const ago =
    lastOutageAt === null || now === null
      ? null
      : `The last outage ended ${now - lastOutageAt < MINUTE ? "a moment" : lengthText(now - lastOutageAt).replace(/ \d+ minutes?$/, "")} ago.`;
  return {
    ...nothing,
    tone: "good",
    headline: "Everything is up",
    after: [
      total === 1
        ? "The service answers."
        : `All ${inWords(total)} services answer.`,
      ago,
    ]
      .filter(Boolean)
      .join(" "),
  };
}

/** Time that still passes: `4m 13s`, and `3 days` once seconds say nothing. */
export const passingText = (ms: number): string =>
  ms >= 2 * DAY ? lengthText(ms) : formatElapsed(ms);

// How long an answer takes

/** One stretch of time on the chart. Without a time and without an outage, nobody checked. */
export type ResponsePoint = {
  /** What an answer took in it, in milliseconds, or null without one. */
  ms: number | null;
  /** Nobody got an answer. */
  down?: boolean;
};

/** The answers in stretches of `stepMs`, up to `to`. The middle one of each counts. */
export function responsePoints(
  checks: readonly Check[],
  { from, to, stepMs }: { from: number; to: number; stepMs: number },
): ResponsePoint[] {
  const steps = Array.from(
    { length: Math.max(1, Math.ceil((to - from) / stepMs)) },
    (): Check[] => [],
  );
  for (const check of checks) {
    if (check.at < from || check.at >= to) continue;
    steps[Math.floor((check.at - from) / stepMs)]!.push(check);
  }
  return steps.map((each) => {
    const times = each
      .flatMap(({ ok, durationMs }) =>
        ok && durationMs !== null ? [durationMs] : [],
      )
      .sort((a, b) => a - b);
    const ms = percentile(times, 0.5);
    return ms === null && each.some(({ ok }) => !ok)
      ? { ms, down: true }
      : { ms };
  });
}

/** What the chart draws and says about its points. */
export function readResponse(points: readonly ResponsePoint[]) {
  const last = points.length - 1;
  const x = (index: number) => (last === 0 ? 100 : (index / last) * 100);
  const outages: Array<{ left: number; width: number }> = [];
  for (let index = 0; index <= last; index++) {
    if (!points[index]!.down) continue;
    let end = index;
    while (points[end + 1]?.down) end++;
    // From the last answer to the next one, and no further into a gap.
    const from = points[index - 1]?.ms != null ? index - 1 : index;
    const to = points[end + 1]?.ms != null ? end + 1 : end;
    const left = last === 0 ? 0 : x(from);
    outages.push({ left, width: Math.max(1, x(to) - left) });
    index = end;
  }
  const times = points
    .flatMap(({ ms }) => (ms === null ? [] : [ms]))
    .sort((a, b) => a - b);
  return {
    history: points.map(({ ms }) => ms),
    outages,
    latest: points.findLast(({ ms }) => ms !== null)?.ms ?? null,
    usual: percentile(times, 0.5),
    slow: percentile(times, 0.95),
    /** The chart for who cannot see it. */
    words(stepMs: number): string {
      if (times.length === 0 && outages.length === 0) return "";
      const count = (is: (point: ResponsePoint) => boolean) =>
        spanText(points.filter(is).length * stepMs);
      const gone = points.some(({ ms, down }) => ms === null && !down);
      return [
        times.length > 0
          ? `Answers took between ${formatLatency(times[0]!)} and ${formatLatency(times.at(-1)!)}.`
          : null,
        outages.length > 0
          ? `There was no answer for ${count(({ down }) => down === true)}.`
          : null,
        gone
          ? `Nobody checked for ${count(({ ms, down }) => ms === null && !down)}.`
          : null,
      ]
        .filter(Boolean)
        .join(" ");
    },
  };
}
export type ResponseView = ReturnType<typeof readResponse>;

/** The large number, and what is beside it. `clock` is when the state began, as `20:09`. */
export function responseText(
  state: KnownState,
  { latest }: Pick<ResponseView, "latest">,
  clock: string | null,
): {
  headline: string;
  tone: "bad" | "muted" | null;
  note: string;
  /** Where the axis ends. */
  end: string;
} {
  const since = clock ? `since ${clock}` : "";
  if (state === "down") {
    return {
      headline: "No answer",
      tone: "bad",
      note: since,
      end: "No answer",
    };
  }
  if (state === "unknown" || latest === null) {
    return {
      headline: "No checks",
      tone: "muted",
      note: state === "unknown" ? since : "",
      end: state === "unknown" ? "We cannot tell" : "now",
    };
  }
  return {
    headline: formatLatency(latest),
    tone: null,
    note: state === "slow" ? "to answer, which is slow" : "to answer, just now",
    end: "now",
  };
}

/** `24 hours ago`, where the chart begins. */
export const beganText = (ms: number): string =>
  ms <= 0
    ? ""
    : `${ms >= HOUR && ms < 2 * DAY ? plural(Math.round(ms / HOUR), "hour") : spanText(ms)} ago`;

/** `30s`, `5m`, for how often something is checked. */
export const everyText = (ms: number): string =>
  ms < MINUTE
    ? `${Math.round(ms / 1000)}s`
    : ms % MINUTE === 0 && ms < HOUR
      ? `${ms / MINUTE}m`
      : formatDuration(ms);

// Incidents

export type IncidentStep = {
  id: string;
  at: number;
  /** `bad` when it got worse, `good` when it got better. */
  tone?: "bad" | "good";
  text: string;
  /** Where it comes from, or more about it. */
  note?: string;
};
export type Incident = {
  id: string;
  title: string;
  startedAt: number;
  /** Null while it goes on. */
  endedAt: number | null;
  /** What happened, in any order. */
  steps: readonly IncidentStep[];
};

const latestFirst =
  <Item>(at: (item: Item) => number) =>
  (a: Item, b: Item) =>
    at(b) - at(a);

/** What still goes on first, and then the newest. The same for the steps of each. */
export const sortIncidents = (incidents: readonly Incident[]): Incident[] =>
  uniqueById(incidents)
    .toSorted(
      (a, b) =>
        Number(b.endedAt === null) - Number(a.endedAt === null) ||
        b.startedAt - a.startedAt,
    )
    .map((each) => ({
      ...each,
      steps: [...uniqueById(each.steps)]
        // Of two at the same moment, the one that came last.
        .reverse()
        .sort(latestFirst((step) => step.at)),
    }));

/** What a list says about a state: how long the answer took, or what is wrong. */
export function stateWord(
  state: KnownState,
  durationMs: number | null,
): string {
  if (state === "down") return "Down";
  if (state === "unknown") return "No checks";
  if (state === "slow") return "Slow";
  return durationMs === null ? "Up" : formatLatency(durationMs);
}

/** `Since 20:09, for 4m 13s`, or `29 October, for 38 minutes`. Only call it in the browser. */
export function incidentText(
  { startedAt, endedAt }: Incident,
  now: number | null,
): string {
  if (endedAt !== null) {
    const day = new Date(startedAt).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "long",
    });
    return `${day}, for ${lengthText(endedAt - startedAt)}`;
  }
  const isToday = now !== null && now - startedAt < DAY;
  const at = isToday
    ? formatClock(startedAt).slice(0, 5)
    : formatMoment(startedAt, 2 * DAY);
  return `Since ${at}${now === null ? "" : `, for ${passingText(now - startedAt)}`}`;
}

/** `20:09`, with its date when the incident began on another day. Only call it in the browser. */
export const stepTime = (at: number, startedAt: number): string =>
  new Date(at).toDateString() === new Date(startedAt).toDateString()
    ? formatClock(at).slice(0, 5)
    : formatMoment(at, 2 * DAY);
