import { Effect, Schema, Stream } from "effect";
import { Mount, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { threshold } from "../core/dither";
import { runDotField } from "../core/dot-field";
import { bannerClass, longestWord } from "../core/status-banner-styles";
import type { Tone } from "../core/tone";
import { passingText, statusOf } from "../core/uptime";
import { Button } from "./button";
import { Notice } from "./notice";
import { nowWhile } from "./now";
import { Service } from "./uptime-schema";

export const StatusBannerProps = Schema.Struct({
  /** Every service there is, in any order. */
  services: Schema.Array(Service),
  /** When the last outage ended, to say how long ago that was. Epoch milliseconds. */
  lastOutageAt: Schema.optional(Schema.NullOr(Schema.Number)),
  /** Shows a placeholder while the services load. */
  loading: Schema.optional(Schema.Boolean),
  /** Says why the services could not be loaded. */
  error: Schema.optional(Schema.NullOr(Schema.String)),
  /** Adds a button to load them again, which sends `RequestedRetry`. */
  canRetry: Schema.optional(Schema.Boolean),
  /** The time to measure against, in place of the clock. The dots stand still then. For tests and still pictures. */
  now: Schema.optional(Schema.Number),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});

export const StatusBannerEvents = UiSchema.TaggedEnum({
  /** Somebody wants to load the services again. */
  RequestedRetry: {},
});

const StatusBannerMessage = UiSchema.TaggedEnum({
  TickedClock: { now: Schema.Number },
  ClickedRetry: {},
});

const FieldTone: Schema.Codec<Tone> = Schema.Literals([
  "waiting",
  "running",
  "good",
  "bad",
  "muted",
]);

/** Dots beside the words, in the colour of the state. */
const RunField = Mount.makeStream(
  "RunField",
  { args: { tone: FieldTone, still: Schema.Boolean } },
  (canvas: HTMLElement, first, changes) =>
    Stream.callback<never>(() =>
      Effect.gen(function* () {
        let latest = first;
        yield* Effect.acquireRelease(
          Effect.sync(() =>
            runDotField(canvas as HTMLCanvasElement, {
              words: () =>
                canvas.closest("section")!.querySelectorAll("[data-words]"),
              tone: () => latest.tone,
              still: () => latest.still,
              threshold: (column, row) => threshold(8, column, row),
            }),
          ),
          (stop) => Effect.sync(stop),
        );
        yield* Stream.runForEach(changes, (next) =>
          Effect.sync(() => (latest = next)),
        ).pipe(Effect.forkScoped);
      }),
    ),
);

/** One sentence that says how all the services are, and since when. */
export const StatusBanner = Html.component({
  name: "StatusBanner",
  props: StatusBannerProps,
  model: Schema.Struct({ now: Schema.NullOr(Schema.Number) }),
  message: StatusBannerMessage,
  events: StatusBannerEvents,
  restore: false,
}).make({
  init: () => ({ now: null }),
  update: {
    TickedClock: ($, { now }) => $.evolve({ now }),
    ClickedRetry: ($) => $.emit(StatusBannerEvents.RequestedRetry()),
  },
  subscriptions: ({ props }) => [
    props.now === undefined &&
      nowWhile(true, (now) => StatusBannerMessage.TickedClock({ now })),
  ],
  view: (h, model) => {
    const {
      services,
      lastOutageAt = null,
      loading = false,
      error,
      canRetry = false,
      className,
    } = h.props;
    const now = h.props.now ?? model.now;
    const { tone, headline, before, since, after } = statusOf(
      services,
      now,
      lastOutageAt,
    );
    return h.section
      .class(bannerClass.root, className)
      .attrs({ "data-brick": "status-banner", "aria-label": "Status" })
      .children(
        error
          ? h.div
              .key("error")
              .class(bannerClass.words)
              .children(
                Notice(h, {
                  alert: true,
                  title: "Could not load the status",
                  text: error,
                  action: canRetry
                    ? [
                        Button(h)
                          .on("click", StatusBannerMessage.ClickedRetry())
                          .children("Try again"),
                      ]
                    : [],
                }),
              )
          : loading
            ? h.div
                .key("loading")
                .class(bannerClass.words)
                .attr("role", "status")
                .children(
                  h.span.class("sr-only").children("Loading the status"),
                  h.div
                    .key("headline")
                    .class(bannerClass.headline)
                    .children(h.div.class(bannerClass.loadingHeadline)),
                  h.div
                    .key("after")
                    .class(bannerClass.after)
                    .children(h.div.class(bannerClass.loadingAfter)),
                )
            : [
                h.div
                  .key("field")
                  .class(bannerClass.field)
                  .attr("aria-hidden", "true")
                  .children(
                    h.canvas.class(bannerClass.dots(tone)).onMount(
                      RunField({
                        tone,
                        still: h.props.now !== undefined,
                      }),
                    ),
                  ),
                h.div
                  .key("words")
                  .class(bannerClass.words)
                  .children(
                    // It speaks when the sentence changes, and not when the time does.
                    h.div
                      .key("headline")
                      .attr("role", "status")
                      .children(
                        h.h2
                          .class(bannerClass.headline)
                          .attr("data-words", "")
                          .style({
                            "--longest": String(longestWord(headline)),
                          })
                          .children(headline),
                      ),
                    h.p
                      .key("after")
                      .class(bannerClass.after)
                      .attr("data-words", "")
                      .children(
                        before,
                        since === null
                          ? null
                          : h.b
                              .class(
                                bannerClass.since,
                                now === null && "invisible",
                              )
                              .children(passingText((now ?? since) - since)),
                        after,
                      ),
                  ),
              ],
      );
  },
});
