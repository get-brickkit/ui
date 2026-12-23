import { cx } from "./styles";

/** Pictures that a key can have instead of letters. */
export type KeyIcon =
  | "command"
  | "option"
  | "enter"
  | "up"
  | "down"
  | "left"
  | "right";

/** What is on a key: the icon when it has one, or else the text. */
type Face = { text: string; icon?: KeyIcon };

const FACES: Record<string, Face> = {
  enter: { text: "Enter", icon: "enter" },
  up: { text: "Up arrow", icon: "up" },
  down: { text: "Down arrow", icon: "down" },
  left: { text: "Left arrow", icon: "left" },
  right: { text: "Right arrow", icon: "right" },
  shift: { text: "Shift" },
  escape: { text: "Esc" },
  tab: { text: "Tab" },
  space: { text: "Space" },
};
/** These are other keys on a Mac, an iPhone or an iPad. */
const BY_SYSTEM: Record<string, readonly [apple: Face, other: Face]> = {
  mod: [{ text: "Command", icon: "command" }, { text: "Ctrl" }],
  alt: [{ text: "Option", icon: "option" }, { text: "Alt" }],
};

/** Only call it in the browser. */
export const isApple = () => /Mac|iPhone|iPad/.test(navigator.platform);

/** `apple` is null while nobody knows. The key then takes its place unseen. */
export function keyFace(name: string, apple: boolean | null) {
  const systems = Object.hasOwn(BY_SYSTEM, name) ? BY_SYSTEM[name] : undefined;
  const face: Face = systems
    ? systems[apple === false ? 1 : 0]
    : Object.hasOwn(FACES, name)
      ? FACES[name]!
      : { text: name.length === 1 ? name.toUpperCase() : name };
  return { ...face, bySystem: systems !== undefined };
}

/** `plain` is a key of its own. `inherit` takes the colours of the button it is on. */
export type KeyTone = "plain" | "inherit";

const TONE: Record<KeyTone, string> = {
  plain: "border-input bg-muted text-muted-foreground",
  inherit: "border-current/28 bg-current/10",
};
export const kbdClass = {
  key: (tone: KeyTone) =>
    cx(
      "inline-grid h-5 min-w-5 place-items-center rounded-sm border border-b-2 px-1.25 font-sans text-[0.6875rem] leading-none font-medium whitespace-nowrap select-none [&_svg]:size-2.75! [&_svg]:stroke-[2.2]",
      TONE[tone],
    ),
  /** Room for "Ctrl", so finding out that it is one moves nothing. */
  bySystem: "inline-grid min-w-8 justify-items-end",
  group: "inline-flex gap-0.75",
};

// The shortcuts of the items

export const SHORTCUTS = {
  find: { keys: ["/"], aria: "/" },
  send: { keys: ["mod", "enter"], aria: "Meta+Enter Control+Enter" },
} as const;

const isTyping = (target: EventTarget | undefined) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

/**
 * Runs when somebody presses a shortcut anywhere on the page, as long as
 * `element` can be used. It looks first, so a page with the same shortcut can
 * leave out an event that is `defaultPrevented`.
 */
export function onShortcut(
  element: HTMLElement,
  shortcut: keyof typeof SHORTCUTS,
  run: () => void,
): () => void {
  const listen = (event: KeyboardEvent) => {
    const { key, metaKey, ctrlKey, altKey, shiftKey } = event;
    const [target] = event.composedPath();
    const command = metaKey || ctrlKey;
    const fits =
      shortcut === "find"
        ? key === "/" && !command && !altKey && !isTyping(target)
        : key === "Enter" && command && !altKey && !shiftKey;
    if (!fits || event.defaultPrevented || event.isComposing) return;
    if (element.closest("[inert]") || !element.checkVisibility()) return;
    // A dialog over the page has its own keys.
    const dialog =
      target instanceof Element && target.closest("dialog, [role=dialog]");
    if (dialog && !dialog.contains(element)) return;
    // And so does another form.
    const form = target instanceof Element && target.closest("form");
    if (shortcut === "send" && form && !form.contains(element)) return;
    event.preventDefault();
    if (!event.repeat) run();
  };
  document.addEventListener("keydown", listen, true);
  return () => document.removeEventListener("keydown", listen, true);
}
