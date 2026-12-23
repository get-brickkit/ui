import { Effect, Schema, Stream } from "effect";
import { Command, Subscription, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { Check, Copy } from "lucide";
import { argumentRows } from "../core/arguments";
import {
  clipText,
  formatCount,
  formatJson,
  PREVIEW_CHARS,
  revealHidden,
  type JsonValue,
} from "../core/format";
import { textBlockClass } from "../core/styles";
import { Button } from "./button";
import { Icon } from "./icon";

const CopyButtonMessage = UiSchema.TaggedEnum({
  ClickedCopy: {},
  SettledCopy: { result: Schema.Literals(["copied", "failed"]) },
  PassedMoment: {},
});

export const CopyResult = Schema.Literals(["copied", "failed"]);
/** Copies a text, and says whether it could. */
export const copyText = (text: string) =>
  // The clipboard is missing on pages served over plain http, which fails too.
  Effect.tryPromise(() => navigator.clipboard.writeText(text)).pipe(
    Effect.match({
      onSuccess: (): typeof CopyResult.Type => "copied",
      onFailure: (): typeof CopyResult.Type => "failed",
    }),
  );
/** How long it says so. */
export const COPIED_FOR = "1.5 seconds";
/** The same for a screen reader. */
export const copySays = <M>(
  h: Html.H<M>,
  result: typeof CopyResult.Type | null,
) =>
  h.span
    .key("says")
    .class("sr-only")
    .attr("role", "status")
    .children(
      result === "copied"
        ? "Copied"
        : result === "failed"
          ? "Could not copy"
          : null,
    );

const WriteText = Command.make(
  "WriteText",
  { args: { text: Schema.String } },
  ({ text }) =>
    Effect.map(copyText(text), (result) =>
      CopyButtonMessage.SettledCopy({ result }),
    ),
);

/** So nothing moves when it says that it is done. */
const copyWidth = (word: boolean | string) =>
  typeof word === "string" ? "min-w-24" : word ? "min-w-12" : "";
export const COPY_WORD = { idle: "Copy", copied: "Copied", failed: "Failed" };

export const CopyButton = Html.component({
  name: "CopyButton",
  props: Schema.Struct({
    text: Schema.String,
    label: Schema.String,
    /** Says "Copy" in place of the icon, or these words. */
    word: Schema.optional(Schema.Union([Schema.Boolean, Schema.String])),
  }),
  model: Schema.Struct({
    result: Schema.NullOr(CopyResult),
    copies: Schema.Number,
  }),
  message: CopyButtonMessage,
}).make({
  init: () => ({ result: null, copies: 0 }),
  update: {
    ClickedCopy: ($) => $.run(WriteText.make({ text: $.props.text })),
    SettledCopy: ($, { result }) =>
      $.evolve({ result, copies: (count) => count + 1 }),
    PassedMoment: ($) => $.evolve({ result: null }),
  },
  subscriptions: ({ model }) => [
    model.result !== null &&
      Subscription.make("moment", [model.copies], () =>
        Stream.fromEffect(
          Effect.as(Effect.sleep(COPIED_FOR), CopyButtonMessage.PassedMoment()),
        ),
      ),
  ],
  view: (h, { result }) => {
    const { word = false } = h.props;
    return h.span.class("contents").children(
      Button(h, { variant: "ghost", size: word ? "text" : "icon" })
        .class(copyWidth(word))
        .attr(
          "aria-label",
          // Words of your own are its name.
          typeof word === "string" ? undefined : h.props.label,
        )
        .on("click", CopyButtonMessage.ClickedCopy())
        .children(
          word
            ? result === null && typeof word === "string"
              ? word
              : COPY_WORD[result ?? "idle"]
            : Icon(h, result === "copied" ? Check : Copy),
        ),
      copySays(h, result),
    );
  },
});

const TextBlockMessage = UiSchema.TaggedEnum({ ClickedMore: {} });

/**
 * Plain text in a box that scrolls. A long text is put in the page piece by
 * piece, because the browser lays out all of it at once. Copy takes all of it.
 */
export const TextBlock = Html.component({
  name: "TextBlock",
  props: Schema.Struct({
    title: Schema.String,
    text: Schema.String,
    tone: Schema.optional(Schema.Literals(["plain", "error"])),
    /** Leaves out the title row. The title still names the box. */
    bare: Schema.optional(Schema.Boolean),
  }),
  model: Schema.Struct({ limit: Schema.Number }),
  message: TextBlockMessage,
}).make({
  init: () => ({ limit: PREVIEW_CHARS }),
  update: ($) => $.evolve({ limit: (limit) => limit + PREVIEW_CHARS * 5 }),
  view: (h, { limit }) => {
    const { title, text, tone = "plain", bare = false } = h.props;
    const shown = clipText(text, limit);
    return h.div.class(textBlockClass.root).children(
      bare
        ? null
        : h.div.class(textBlockClass.header).children(
            h.span.class(textBlockClass.title).children(title),
            CopyButton(h, {
              props: { text, label: `Copy ${title.toLowerCase()}` },
            }),
          ),
      h.pre
        .class(textBlockClass.body, tone === "error" && textBlockClass.error)
        .attrs({
          // A box that scrolls has to be reachable with the keyboard.
          tabindex: "0",
          role: "group",
          "aria-label": revealHidden(title),
        })
        .children(revealHidden(shown.text) || "Empty"),
      shown.hidden > 0
        ? h.div
            .class(textBlockClass.more)
            .children(
              h.span(`${formatCount(shown.hidden)} more characters`),
              Button(h)
                .on("click", TextBlockMessage.ClickedMore())
                .children("Show more"),
            )
        : null,
    );
  },
});

/** Named values, one per row, or as JSON when they are not an object. */
export const ArgumentList = <M>(
  h: Html.H<M>,
  options: { readonly title: string; readonly value: JsonValue },
) => {
  const { title, value } = options;
  const rows = argumentRows(value);
  if (rows === null) {
    return TextBlock(h, {
      key: title,
      props: { title, text: formatJson(value) },
    });
  }
  return h.div.children(
    h.div.class(textBlockClass.header).children(
      h.span.class(textBlockClass.title).children(title),
      CopyButton(h, {
        key: title,
        props: {
          text: formatJson(value),
          label: `Copy ${title.toLowerCase()}`,
        },
      }),
    ),
    rows.length === 0
      ? h.p.class(textBlockClass.empty).children(`No ${title.toLowerCase()}`)
      : h.dl
          .class(textBlockClass.list)
          .attr("aria-label", title)
          .children(
            rows.map((row) =>
              h.div
                .key(row.name)
                .class(row.wide ? textBlockClass.wideRow : textBlockClass.row)
                .children(
                  h.dt
                    .class(textBlockClass.key)
                    .children(revealHidden(row.name)),
                  h.dd.class(textBlockClass.value).children(
                    row.long
                      ? TextBlock(h, {
                          key: `${title} ${row.name}`,
                          props: {
                            title: row.name,
                            text: row.text,
                            bare: true,
                          },
                        })
                      : revealHidden(row.text),
                  ),
                ),
            ),
          ),
  );
};
