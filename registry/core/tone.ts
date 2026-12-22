/** What a state means, which decides its colour and its icon. */
export type Tone = "waiting" | "running" | "good" | "bad" | "muted";

/** The icon. A connection has its own, so "live" never looks like "done". */
export type Mark = Tone | "live" | "offline";
