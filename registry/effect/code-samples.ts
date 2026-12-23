import { Schema } from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  LANGUAGES,
  sampleText,
  sampleTokens,
  tokenRuns,
  type SampleLanguage as Language,
} from "../core/api-samples";
import { barClass, markedClass, TOKEN } from "../core/api-styles";
import { sampleClass } from "../core/code-samples-styles";
import { revealHidden } from "../core/format";
import { ApiCall, ApiOperation, SampleLanguage } from "./api-schema";
import { Segmented } from "./choice";
import { CopyButton } from "./text-block";

export const CodeSamplesProps = Schema.Struct({
  /** The endpoint that is called. */
  operation: ApiOperation,
  /** The values of the request. `readDraft` makes them from what is in the form. */
  call: ApiCall,
  /** The address of the API, in place of the one in the document. */
  server: Schema.optional(Schema.String),
  /** The language that shows first. */
  defaultLanguage: Schema.optional(SampleLanguage),
  /** The field that is marked here, in the form and in the answer, such as `items.sku`. */
  marked: Schema.optional(Schema.NullOr(Schema.String)),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});

export const CodeSamplesEvents = UiSchema.TaggedEnum({
  /** Somebody points at a field, or leaves it, which is null. */
  RequestedMark: { field: Schema.NullOr(Schema.String) },
});

const CodeSamplesMessage = UiSchema.TaggedEnum({
  PickedLanguage: { language: SampleLanguage },
  MarkedField: { field: Schema.NullOr(Schema.String) },
});

/** The code that makes a request, in three languages. */
export const CodeSamples = Html.component({
  name: "CodeSamples",
  props: CodeSamplesProps,
  model: Schema.Struct({ language: SampleLanguage }),
  message: CodeSamplesMessage,
  events: CodeSamplesEvents,
}).make({
  init: ($) => ({ language: $.props.defaultLanguage ?? "curl" }),
  update: {
    PickedLanguage: ($, { language }) => $.evolve({ language }),
    MarkedField: ($, { field }) =>
      $.emit(CodeSamplesEvents.RequestedMark({ field })),
  },
  view: (h, { language }) => {
    const { operation, call, server, marked = null, className } = h.props;
    const tokens = sampleTokens(language, operation, call, server);
    const mark = (field: string | null) =>
      CodeSamplesMessage.MarkedField({ field });
    return h.section
      .class(sampleClass.root, className)
      .attrs({ "data-brick": "code-samples", "aria-label": "Code" })
      .children(
        h.header.class(barClass).children(
          h.span.class("mr-auto flex").children(
            Segmented(h, {
              label: "Language",
              value: language,
              onValueChange: (next: Language) =>
                CodeSamplesMessage.PickedLanguage({ language: next }),
              options: LANGUAGES,
            }),
          ),
          CopyButton(h, {
            props: {
              text: sampleText(tokens),
              label: "Copy the code",
              word: true,
            },
          }),
        ),
        h.pre
          .class(sampleClass.code)
          .attrs({
            // A box that scrolls has to be reachable with the keyboard.
            tabindex: "0",
            role: "group",
            "aria-label": revealHidden(`${operation.method} request`),
          })
          .children(
            tokenRuns(tokens).map((run, index) => {
              const text = run.tokens.map((token, place) =>
                h.span
                  .key(String(place))
                  .class(token.kind && TOKEN[token.kind])
                  .children(revealHidden(token.text)),
              );
              const span = h.span.key(String(index));
              return run.mark === null
                ? span.children(text)
                : span
                    .class(markedClass)
                    .attr(
                      "data-marked",
                      run.mark === marked ? "true" : undefined,
                    )
                    .on("pointerenter", mark(run.mark))
                    .on("pointerleave", mark(null))
                    .children(text);
            }),
          ),
      );
  },
});
