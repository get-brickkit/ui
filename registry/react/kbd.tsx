"use client";

import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Command,
  CornerDownLeft,
  Option,
} from "lucide-react";
import {
  isApple,
  kbdClass,
  keyFace,
  type KeyIcon,
  type KeyTone,
} from "../core/kbd";
import { cx } from "../core/styles";
import { useInBrowser } from "./use-now";

const ICONS = {
  command: Command,
  option: Option,
  enter: CornerDownLeft,
  up: ArrowUp,
  down: ArrowDown,
  left: ArrowLeft,
  right: ArrowRight,
} satisfies Record<KeyIcon, unknown>;

export type KbdProps = {
  /** The key: a letter, or `mod`, `alt`, `shift`, `enter`, `escape`, `tab`, `space`, `up`, `down`, `left` or `right`. `mod` is ⌘ on a Mac and Ctrl elsewhere. */
  name: string;
  /** `inherit` takes the colours of the button that the key is on. */
  tone?: KeyTone | undefined;
  /** Leaves the key out for screen readers. For a control that has `aria-keyshortcuts`. */
  silent?: boolean | undefined;
  /** Classes for the key, for its place. */
  className?: string | undefined;
};

/** One key. */
export function Kbd({
  name,
  tone = "plain",
  silent = false,
  className,
}: KbdProps) {
  const inBrowser = useInBrowser();
  const { text, icon, bySystem } = keyFace(name, inBrowser ? isApple() : null);
  const Icon = icon && ICONS[icon];
  const key = (
    <kbd
      aria-hidden={silent || undefined}
      className={cx(
        kbdClass.key(tone),
        bySystem && !inBrowser && "invisible",
        className,
      )}
    >
      {Icon ? (
        <>
          <Icon aria-hidden="true" />
          <span className="sr-only">{text}</span>
        </>
      ) : (
        text
      )}
    </kbd>
  );
  return bySystem ? <span className={kbdClass.bySystem}>{key}</span> : key;
}

export type KbdGroupProps = {
  /** The keys, by the names that `Kbd` takes. */
  keys: readonly string[];
  /** `inherit` takes the colours of the button that the keys are on. */
  tone?: KeyTone | undefined;
  /** Leaves the keys out for screen readers. For a control that has `aria-keyshortcuts`. */
  silent?: boolean | undefined;
  /** Classes for the group, for its place. */
  className?: string | undefined;
};

/** Keys that are pressed together. */
export function KbdGroup({
  keys,
  tone = "plain",
  silent = false,
  className,
}: KbdGroupProps) {
  return (
    <span
      className={cx(kbdClass.group, className)}
      aria-hidden={silent || undefined}
    >
      {keys.map((name) => (
        <Kbd key={name} name={name} tone={tone} />
      ))}
    </span>
  );
}
