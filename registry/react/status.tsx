import {
  CircleCheck,
  CircleDashed,
  CircleX,
  Clock,
  LoaderCircle,
} from "lucide-react";
import { cx, SPIN, statusClass } from "../core/styles";
import type { Tone } from "../core/tone";

const ICON = {
  waiting: Clock,
  running: LoaderCircle,
  good: CircleCheck,
  bad: CircleX,
  muted: CircleDashed,
} satisfies Record<Tone, unknown>;

/** A state in words, with an icon, so colour is never the only sign. */
export function Status({
  tone,
  label,
  iconOnly = false,
  className,
}: {
  tone: Tone;
  label: string;
  /** Leaves the words to screen readers and the tooltip. */
  iconOnly?: boolean;
  className?: string;
}) {
  const Icon = ICON[tone];
  return (
    <span
      className={cx(statusClass(tone), iconOnly && "shrink-0", className)}
      data-tone={tone}
      title={iconOnly ? label : undefined}
    >
      <Icon aria-hidden="true" className={tone === "running" ? SPIN : ""} />
      <span className={iconOnly ? "sr-only" : "truncate"}>{label}</span>
    </span>
  );
}
