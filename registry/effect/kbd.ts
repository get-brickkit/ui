import { Effect, Queue, Schema, Stream } from "effect";
import { Subscription, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Command,
  CornerDownLeft,
  Option,
} from "lucide";
import {
  isApple,
  kbdClass,
  keyFace,
  type KeyIcon,
  type KeyTone,
} from "../core/kbd";
import { Icon, type IconNode } from "./icon";

const ICONS: Record<KeyIcon, IconNode> = {
  command: Command,
  option: Option,
  enter: CornerDownLeft,
  up: ArrowUp,
  down: ArrowDown,
  left: ArrowLeft,
  right: ArrowRight,
};

const Tone: Schema.Codec<KeyTone> = Schema.Literals(["plain", "inherit"]);

export const KbdProps = Schema.Struct({
  /** The key: a letter, or `mod`, `alt`, `shift`, `enter`, `escape`, `tab`, `space`, `up`, `down`, `left` or `right`. `mod` is ⌘ on a Mac and Ctrl elsewhere. */
  name: Schema.String,
  /** `inherit` takes the colours of the button that the key is on. */
  tone: Schema.optional(Tone),
  /** Leaves the key out for screen readers. For a control that has `aria-keyshortcuts`. */
  silent: Schema.optional(Schema.Boolean),
  /** Classes for the key, for its place. */
  className: Schema.optional(Schema.String),
});

export const KbdGroupProps = Schema.Struct({
  /** The keys, by the names that `Kbd` takes. */
  keys: Schema.Array(Schema.String),
  /** `inherit` takes the colours of the button that the keys are on. */
  tone: Schema.optional(Tone),
  /** Leaves the keys out for screen readers. For a control that has `aria-keyshortcuts`. */
  silent: Schema.optional(Schema.Boolean),
  /** Classes for the group, for its place. */
  className: Schema.optional(Schema.String),
});

const KbdMessage = UiSchema.TaggedEnum({
  FoundSystem: { apple: Schema.Boolean },
});
const KbdModel = Schema.Struct({ apple: Schema.NullOr(Schema.Boolean) });

/** Asks the browser once, because the server cannot know. */
const askSystem = Subscription.make("system", [], () =>
  Stream.callback<typeof KbdMessage.Type>((queue) =>
    Effect.sync(() => {
      Queue.offerUnsafe(queue, KbdMessage.FoundSystem({ apple: isApple() }));
    }),
  ),
);

const keyOf = <M>(
  h: Html.H<M>,
  name: string,
  apple: boolean | null,
  options: {
    readonly tone: KeyTone;
    readonly silent?: boolean;
    readonly className?: string | undefined;
  },
) => {
  const { text, icon, bySystem } = keyFace(name, apple);
  const key = h.kbd
    .key(name)
    .class(
      kbdClass.key(options.tone),
      bySystem && apple === null && "invisible",
      options.className,
    )
    .attr("aria-hidden", options.silent ? "true" : undefined)
    .children(
      icon
        ? [Icon(h, ICONS[icon]), h.span.class("sr-only").children(text)]
        : text,
    );
  return bySystem
    ? h.span.key(name).class(kbdClass.bySystem).children(key)
    : key;
};

/** One key. */
export const Kbd = Html.component({
  name: "Kbd",
  props: KbdProps,
  model: KbdModel,
  message: KbdMessage,
}).make({
  init: () => ({ apple: null }),
  update: { FoundSystem: ($, { apple }) => $.evolve({ apple }) },
  subscriptions: () => [askSystem],
  view: (h, { apple }) => {
    const { name, tone = "plain", silent = false, className } = h.props;
    return keyOf(h, name, apple, { tone, silent, className });
  },
});

/** Keys that are pressed together. */
export const KbdGroup = Html.component({
  name: "KbdGroup",
  props: KbdGroupProps,
  model: KbdModel,
  message: KbdMessage,
}).make({
  init: () => ({ apple: null }),
  update: { FoundSystem: ($, { apple }) => $.evolve({ apple }) },
  subscriptions: () => [askSystem],
  view: (h, { apple }) => {
    const { keys, tone = "plain", silent = false, className } = h.props;
    return h.span
      .class(kbdClass.group, className)
      .attr("aria-hidden", silent ? "true" : undefined)
      .children(keys.map((name) => keyOf(h, name, apple, { tone })));
  },
});
