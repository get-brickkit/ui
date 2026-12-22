import {
  CircleCheck,
  CircleDashed,
  CircleX,
  Clock,
  LoaderCircle,
  Radio,
  Unplug,
} from "lucide-react";
import { cx, SPIN, statusClass } from "../core/styles";
import type { Mark, Tone } from "../core/tone";

const ICON = {
  waiting: Clock,
  running: LoaderCircle,
  good: CircleCheck,
  bad: CircleX,
  muted: CircleDashed,
  live: Radio,
  offline: Unplug,
} satisfies Record<Mark, unknown>;

/** A state in words, with an icon, so colour is never the only sign. */
export function Status({
  tone,
  mark = tone,
  label,
  iconOnly = false,
  className,
}: {
  tone: Tone;
  /** The icon, when it is not the usual one of the tone. */
  mark?: Mark;
  label: string;
  /** Leaves the words to screen readers and the tooltip. */
  iconOnly?: boolean;
  className?: string;
}) {
  const Icon = ICON[mark];
  return (
    <span
      className={cx(statusClass(tone), iconOnly && "shrink-0", className)}
      data-tone={tone}
      title={iconOnly ? label : undefined}
    >
      <Icon aria-hidden="true" className={mark === "running" ? SPIN : ""} />
      <span className={iconOnly ? "sr-only" : "truncate"}>{label}</span>
    </span>
  );
}
