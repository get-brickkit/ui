import { Effect, Queue, Schema, Stream } from "effect";
import { Mount, Subscription, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { onShortcut, SHORTCUTS } from "../core/kbd";
import type { LogSnapshot } from "../core/log-feed";
import { showTop, walkIntoLines } from "../core/log-stream";
import {
  bucketLines,
  findLines,
  searchFor,
  showLines,
  traceOf,
  traceUrlOf,
  type LogLevel as Level,
  type LogLine as Line,
} from "../core/logs";
import { logFeed } from "../core/logs-example";
import { BARE, logsScreenClass } from "../core/logs-screen-styles";
import { buttonClass } from "../core/styles";
import { chartRange, type ChosenWindow as Window } from "../core/window";
import { attach } from "./attach";
import { Button } from "./button";
import { Segmented } from "./choice";
import { Kbd } from "./kbd";
import { LogLevel, LogLine } from "./log-schema";
import { LogStream } from "./log-stream";
import { LogVolume } from "./log-volume";
import { remember } from "./remember";
import { ChosenWindow } from "./window-schema";

export const LogsScreenProps = Schema.Struct({
  /** Stops at what is there now. */
  paused: Schema.optional(Schema.Boolean),
  /** Where a trace opens, with `{trace}` in the place of its id. Without it an open line has no link. */
  traceUrl: Schema.optional(Schema.String),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});

/** The chart shows the last 60 of these, which is fifteen minutes. */
const BUCKET_MS = 15_000;
const BUCKETS = 60;
const ALL = "*";

const LogsScreenMessage = UiSchema.TaggedEnum({
  ReceivedLines: { now: Schema.Number, lines: Schema.Array(LogLine) },
  UpdatedSearch: { search: Schema.String },
  /** Somebody chose a value of an open line. */
  PickedValue: { name: Schema.String, value: Schema.String },
  PressedEscape: {},
  ClickedPause: {},
  PickedService: { service: Schema.String },
  ChangedLevels: { hidden: Schema.Array(LogLevel) },
  ChangedWindow: { window: Schema.NullOr(ChosenWindow) },
  OpenedLine: { id: Schema.NullOr(Schema.String) },
  ClearedSearch: {},
});

const receive = ({ now, lines }: LogSnapshot) =>
  LogsScreenMessage.ReceivedLines({ now, lines });

const followFeed = Subscription.make("feed", [], () =>
  Stream.callback<typeof LogsScreenMessage.Type>((queue) =>
    Effect.acquireRelease(
      Effect.sync(() => {
        const send = () => Queue.offerUnsafe(queue, receive(logFeed.get()));
        const stop = logFeed.subscribe(send);
        // Another screen may have moved it on.
        send();
        return stop;
      }),
      (stop) => Effect.sync(stop),
    ),
  ),
);

const FollowKeys = attach("FollowLogKeys", (root) => {
  const search = root.querySelector("input")!;
  const stops = [
    walkIntoLines(root),
    onShortcut(search, "find", () => {
      search.focus();
      search.select();
    }),
  ];
  return () => stops.forEach((stop) => stop());
});

/** The search is above the lines, so the page goes there when it changes from below. */
const ShowTop = Mount.makeStream(
  "ShowTop",
  { args: { picks: Schema.Number } },
  (root: HTMLElement, first, changes) =>
    Stream.callback<never>(() =>
      Stream.runForEach(changes, ({ picks }) =>
        Effect.sync(() => {
          if (picks !== first.picks) showTop(root);
        }),
      ).pipe(Effect.forkScoped),
    ),
);

const viewOf = remember(
  (
    lines: readonly Line[],
    now: number,
    search: string,
    service: string,
    hidden: readonly Level[],
    window: Window | null,
  ) => {
    // It moves on with `now`, and holds still while a window is chosen.
    const range = chartRange(now, BUCKET_MS, BUCKETS, window);
    const found = findLines(lines, search, service === ALL ? null : service);
    return {
      buckets: bucketLines(found, range, BUCKET_MS),
      shown: showLines(found, window ?? range, hidden),
    };
  },
);

const filtersOf = remember(
  (
    hidden: readonly Level[],
    search: string,
    service: string,
    window: Window | null,
  ) => ({ hidden, search, service, window }),
);

const isNarrowed = (by: {
  readonly search: string;
  readonly service: string;
  readonly window: Window | null;
}) => by.search.trim() !== "" || by.window !== null || by.service !== ALL;

const SERVICES = [
  [ALL, "All services"] as const,
  ...logFeed.services.map((name) => [name, name] as const),
];

/** Log lines as they come in, with a search, and how many there are over time. */
export const LogsScreen = Html.component({
  name: "LogsScreen",
  props: LogsScreenProps,
  model: Schema.Struct({
    now: Schema.Number,
    lines: Schema.Array(LogLine),
    stopped: Schema.Boolean,
    search: Schema.String,
    service: Schema.String,
    hidden: Schema.Array(LogLevel),
    window: Schema.NullOr(ChosenWindow),
    openId: Schema.NullOr(Schema.String),
    /** How often a value was picked. Each one goes to the search. */
    picks: Schema.Number,
  }),
  message: LogsScreenMessage,
}).make({
  init: ($) => {
    // Paused, nothing brings the newer ones, and another screen may have them.
    const { now, lines } = $.props.paused ? logFeed.get() : logFeed.first;
    return {
      now,
      lines,
      stopped: false,
      search: "",
      service: ALL,
      hidden: ["debug"],
      window: null,
      openId: null,
      picks: 0,
    };
  },
  update: {
    ReceivedLines: ($, { now, lines }) => $.set({ ...$.model, now, lines }),
    UpdatedSearch: ($, { search }) => $.evolve({ search, openId: null }),
    PickedValue: ($, { name, value }) =>
      $.evolve({
        search: searchFor(name, value),
        openId: null,
        picks: (count) => count + 1,
      }),
    PressedEscape: ($) =>
      $.model.openId === null
        ? $.evolve({ search: "" })
        : $.evolve({ openId: null }),
    ClickedPause: ($) => $.evolve({ stopped: (was) => !was }),
    PickedService: ($, { service }) => $.evolve({ service }),
    ChangedLevels: ($, { hidden }) => $.set({ ...$.model, hidden }),
    ChangedWindow: ($, { window }) => $.set({ ...$.model, window }),
    OpenedLine: ($, { id }) => $.evolve({ openId: id }),
    ClearedSearch: ($) =>
      $.set(
        isNarrowed($.model)
          ? {
              ...$.model,
              search: "",
              service: ALL,
              window: null,
              openId: null,
            }
          : { ...$.model, hidden: [] },
      ),
  },
  subscriptions: ({ model, props }) => [
    !props.paused && !model.stopped && followFeed,
  ],
  view: (h, model) => {
    const { paused = false, traceUrl, className } = h.props;
    const { now, lines, search, service, hidden, window, openId } = model;
    const still = paused || model.stopped;
    const view = viewOf(lines, now, search, service, hidden, window);
    const open = openId === null ? null : lines.find(({ id }) => id === openId);
    const trace = open ? traceOf(open) : null;
    const find = (text: string) =>
      LogsScreenMessage.UpdatedSearch({ search: text });

    return h.div
      .class(logsScreenClass.root, className)
      .onMount(ShowTop({ picks: model.picks }))
      .children(
        h.div
          .class(logsScreenClass.grid)
          .onMount(FollowKeys())
          .children(
            h.div
              .key("find")
              .class(logsScreenClass.find)
              .children(
                h.input
                  .key("search")
                  .class(logsScreenClass.search)
                  .attrs({
                    type: "search",
                    placeholder: "Find a line",
                    "aria-label": "Search the lines",
                    "aria-keyshortcuts": SHORTCUTS.find.aria,
                    autocomplete: "off",
                    spellcheck: "false",
                  })
                  .value(search)
                  .on("input", ({ value }) => find(value))
                  .on(
                    "keydown",
                    ({ key }) =>
                      key === "Escape"
                        ? LogsScreenMessage.PressedEscape()
                        : undefined,
                    { preventDefault: true },
                  ),
                Kbd(h, {
                  props: {
                    name: "/",
                    silent: true,
                    className: logsScreenClass.key,
                  },
                }),
                h.button
                  .key("live")
                  .class(logsScreenClass.live)
                  .attr("type", "button")
                  .on("click", LogsScreenMessage.ClickedPause())
                  .children(
                    h.i
                      .class(
                        still
                          ? logsScreenClass.pausedMark
                          : logsScreenClass.liveMark,
                      )
                      .attr("aria-hidden", "true"),
                    h.span
                      .class(logsScreenClass.liveWord)
                      .children(still ? "Paused" : "Live"),
                    h.span
                      .class("sr-only")
                      .children(still ? ", go on" : ", pause"),
                  ),
              ),
            LogVolume(h, {
              props: {
                buckets: view.buckets,
                bucketMs: BUCKET_MS,
                hidden,
                canHide: true,
                window,
                canChoose: true,
                live: !still,
                className: BARE,
              },
              slots: {
                // A list, because TypeScript 6 gives up on the type of one element.
                actions: [
                  Segmented(h, {
                    label: "Service",
                    value: service,
                    onValueChange: (next) =>
                      LogsScreenMessage.PickedService({ service: next }),
                    options: SERVICES,
                  }),
                ],
              },
              onEmit: {
                RequestedHidden: (event) =>
                  LogsScreenMessage.ChangedLevels({ hidden: event.hidden }),
                RequestedWindow: (event) =>
                  LogsScreenMessage.ChangedWindow({ window: event.window }),
                RequestedRetry: () => undefined,
              },
            }),
            LogStream(h, {
              props: {
                lines: view.shown,
                allLines: lines,
                search,
                openId,
                canOpen: true,
                canPick: true,
                resetKey: filtersOf(hidden, search, service, window),
                loading: lines === logFeed.first.lines && lines.length === 0,
                canClearSearch:
                  isNarrowed(model) || (lines.length > 0 && hidden.length > 0),
                className: BARE,
              },
              slots: {
                actions: trace
                  ? [
                      Button(h, { variant: "ghost", size: "text" })
                        .key("only")
                        .on(
                          "click",
                          LogsScreenMessage.PickedValue({
                            name: trace.name,
                            value: trace.text,
                          }),
                        )
                        .children("Only this request"),
                      traceUrl
                        ? h.a
                            .key("trace")
                            .class(buttonClass("ghost", "text"))
                            .attr("href", traceUrlOf(traceUrl, trace.text))
                            .children("Open the trace")
                        : null,
                    ]
                  : [],
              },
              onEmit: {
                RequestedOpen: ({ id }) => LogsScreenMessage.OpenedLine({ id }),
                RequestedPick: ({ name, value }) =>
                  LogsScreenMessage.PickedValue({ name, value }),
                RequestedClear: () => LogsScreenMessage.ClearedSearch(),
                RequestedRetry: () => undefined,
              },
            }),
          ),
      );
  },
});
