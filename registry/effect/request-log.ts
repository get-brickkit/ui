import { Effect, Queue, Schema, Stream } from "effect";
import { Component, Mount, UiSchema, UiStruct } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";
import { LoaderCircle } from "lucide";
import {
  formatClock,
  formatCount,
  formatDate,
  formatElapsed,
  formatLatency,
  revealHidden,
} from "../core/format";
import {
  drawnRows,
  NOT_READING,
  readList,
  rowForKey,
  rowId,
  scrollToRow,
  viewOf,
} from "../core/long-list";
import {
  DATED,
  isSameList,
  LEFT_TEXT,
  listRows,
  logScale,
} from "../core/request-log";
import { logClass, ROW_HEIGHT, SIZES } from "../core/request-log-styles";
import {
  OUTCOME_TONE,
  outcomeOf,
  sortRequests,
  SORTS,
  statusText,
  type ApiRequest as Request,
} from "../core/requests";
import { panelHead, SPIN, TONE_TEXT } from "../core/styles";
import { Button } from "./button";
import { Segmented } from "./choice";
import { Icon } from "./icon";
import { Notice } from "./notice";
import { nowWhile } from "./now";
import { remember } from "./remember";
import { ApiRequest, RequestSort } from "./request-schema";

export const RequestLogProps = Schema.Struct({
  /** The requests to list, in any order. `filterRequests` picks them. */
  requests: Schema.Array(ApiRequest),
  /** How many there are without the filters, to say "99 of 344". */
  total: Schema.optional(Schema.Number),
  /** What comes first. */
  sort: RequestSort,
  /** The request that is chosen. */
  selectedId: Schema.optional(Schema.NullOr(Schema.String)),
  /** Lets somebody choose a request, which sends `RequestedSelection`. Without it the list only scrolls. */
  canSelect: Schema.optional(Schema.Boolean),
  /** Pass your filters here. When they change, a list that holds still shows the new result at once. */
  resetKey: Schema.optional(Schema.Unknown),
  /** Adds a button to take the filters away, which sends `RequestedClear`. Leave it out when there are none. */
  canClearFilters: Schema.optional(Schema.Boolean),
  /** From this duration on, in milliseconds, a request is drawn as slow. */
  slowMs: Schema.optional(Schema.Number),
  /** Shows a placeholder while the requests load. */
  loading: Schema.optional(Schema.Boolean),
  /** Says why the requests could not be loaded. Requests you still pass stay in view. */
  error: Schema.optional(Schema.NullOr(Schema.String)),
  /** Adds a button to load them again, which sends `RequestedRetry`. */
  canRetry: Schema.optional(Schema.Boolean),
  /** The time to measure running requests against, in place of the clock. For tests and still pictures. */
  now: Schema.optional(Schema.Number),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});
type Props = typeof RequestLogProps.Type;

export const RequestLogEvents = UiSchema.TaggedEnum({
  /** Somebody chose another order. */
  RequestedSort: { sort: RequestSort },
  /** Somebody chose a request, with a press or with the arrow keys. */
  RequestedSelection: { id: Schema.String },
  /** Somebody wants to take the filters away. */
  RequestedClear: {},
  /** Somebody wants to load the requests again. */
  RequestedRetry: {},
});

const Box = Schema.Struct({ top: Schema.Number, height: Schema.Number });

const RequestLogMessage = UiSchema.TaggedEnum({
  TickedClock: { now: Schema.Number },
  MovedBox: { box: Box },
  EnteredPointer: {},
  LeftPointer: {},
  FocusedList: {},
  BlurredList: {},
  PressedKey: { row: Schema.Number, id: Schema.String },
  ClickedRow: { id: Schema.String },
  ClickedNew: {},
  ChangedList: {},
  PickedSort: { sort: RequestSort },
  ClickedClear: {},
  ClickedRetry: {},
});

const RequestLogModel = Schema.Struct({
  now: Schema.NullOr(Schema.Number),
  view: Schema.Struct({ first: Schema.Number, count: Schema.Number }),
  pointer: Schema.Boolean,
  keyboard: Schema.Boolean,
  held: Schema.NullOr(
    Schema.Struct({
      list: Schema.Array(ApiRequest),
      sort: RequestSort,
      resetKey: Schema.Unknown,
    }),
  ),
  /** The row to bring into view. `id` tells two requests for one row apart. */
  goTo: Schema.Struct({ row: Schema.Number, id: Schema.Number }),
});
type Model = typeof RequestLogModel.Type;

/** Says where the list is scrolled to and how tall it is, and scrolls it. */
const FollowList = Mount.makeStream(
  "FollowList",
  { args: RequestLogModel.fields.goTo.fields },
  (node: HTMLElement, first, changes) =>
    Stream.callback<typeof Box.Type>(
      Effect.fnUntraced(function* (queue) {
        const box = () => ({ top: node.scrollTop, height: node.clientHeight });
        const send = () => Queue.offerUnsafe(queue, box());
        yield* Effect.acquireRelease(
          Effect.sync(() => {
            const observer = new ResizeObserver(send);
            observer.observe(node);
            node.addEventListener("scroll", send, { passive: true });
            return observer;
          }),
          (observer) =>
            Effect.sync(() => {
              observer.disconnect();
              node.removeEventListener("scroll", send);
            }),
        );
        yield* Stream.runForEach(changes, ({ row, id }) =>
          Effect.sync(() => {
            if (id !== first.id)
              node.scrollTop = scrollToRow(row, box(), SIZES);
          }),
        ).pipe(Effect.forkScoped);
      }),
    ),
);

const sorted = remember(sortRequests);
const rowsOf = remember(listRows);
const scaleOf = remember(logScale);

const latestOf = (props: Props) => ({
  list: sorted(props.requests, props.sort),
  sort: props.sort,
  resetKey: props.resetKey,
});

/** Holds on to the list while somebody reads it. */
function settle(model: Model, props: Props): Model {
  const reading = readList(model, latestOf(props), isSameList);
  return reading === model ? model : { ...model, ...reading };
}

const List = Html.ref("RequestLogList", "div");
const Title = Html.ref("RequestLogTitle", "h2");

const RequestLogDef = Html.component({
  name: "RequestLog",
  props: RequestLogProps,
  model: RequestLogModel,
  message: RequestLogMessage,
  events: RequestLogEvents,
  restore: false,
});

/** One request, drawn again only when something in it changed. */
const row = <M>(
  h: Html.H<M>,
  request: Request,
  id: string,
  time: string,
  place: number,
  of: number,
  selected: boolean,
  /** Its length as a share of the longest, or null while it runs. */
  bar: number | null,
  slow: boolean,
  took: string,
  /** It ran when it left the list. */
  left: boolean,
  clicked: (id: string) => M,
) => {
  const outcome = left ? null : outcomeOf(request);
  const status = left ? LEFT_TEXT : statusText(request);
  return h.div
    .key(id)
    .id(id)
    .class(logClass.row)
    .style({ height: `${ROW_HEIGHT}px` })
    .attrs({
      role: "option",
      "aria-selected": `${selected}`,
      "aria-posinset": String(place),
      "aria-setsize": String(of),
      "data-outcome": outcome ?? undefined,
    })
    .on("click", () => clicked(request.id))
    .children(
      h.span.class(logClass.time).children(time),
      h.span.class(logClass.method).children(revealHidden(request.method)),
      h.span
        .class(
          logClass.status,
          TONE_TEXT[outcome ? OUTCOME_TONE[outcome] : "muted"],
        )
        .children(
          request.durationMs !== null && request.status !== null
            ? status
            : h.span
                .attr("title", status)
                .children(
                  outcome === "running"
                    ? Icon(h, LoaderCircle).class(SPIN)
                    : h.span.attr("aria-hidden", "true").children("–"),
                  h.span.class("sr-only").children(status),
                ),
        ),
      h.span
        .class(logClass.route)
        .attr("title", revealHidden(request.route))
        .children(revealHidden(request.route)),
      h.span
        .class(logClass.note, request.error ? TONE_TEXT.bad : TONE_TEXT.muted)
        .children(
          revealHidden(request.error?.message ?? request.handler ?? ""),
        ),
      h.span.class(logClass.took).children(
        bar === null
          ? null
          : h.i
              .class(logClass.bar)
              .attrs({
                "aria-hidden": "true",
                "data-slow": slow ? "true" : undefined,
              })
              .style({ width: `max(2px, ${bar * 2.75}rem)` }),
        h.span.class(logClass.duration).children(took),
      ),
    );
};
const clickedRow = (id: string) => RequestLogMessage.ClickedRow({ id });

const list = RequestLogDef.fragment(
  (h, model: Model, rows: readonly Request[], left: ReadonlySet<string>) => {
    const { selectedId = null, canSelect = false, slowMs = 600 } = h.props;
    const now = h.props.now ?? model.now;
    const { longest, dated } = scaleOf(rows);
    const id = h.id("list");
    const [start, end] = drawnRows(model.view, rows.length);
    const drawn = rows.slice(start, end);
    return h.div
      .ref(List)
      .class(logClass.list)
      .style(dated ? DATED : {})
      .attrs({
        role: "listbox",
        "aria-label": "Requests",
        tabindex: "0",
        "aria-activedescendant": drawn.some((each) => each.id === selectedId)
          ? rowId(id, selectedId!)
          : undefined,
      })
      .onMount(
        FollowList(model.goTo).pipe(
          Mount.map((box) => RequestLogMessage.MovedBox({ box })),
        ),
      )
      .on(
        "keydown",
        ({ key, meta, alt, ctrl }) => {
          // Without a choice to make, the keys scroll the list as they always do.
          if (!canSelect || meta || alt || ctrl) return undefined;
          const at = rows.findIndex((each) => each.id === selectedId);
          const to = rowForKey(key, at, rows.length, model.view);
          return to === null
            ? undefined
            : RequestLogMessage.PressedKey({ row: to, id: rows[to]!.id });
        },
        { preventDefault: true },
      )
      .on("focus", ({ focusVisible }) =>
        focusVisible ? RequestLogMessage.FocusedList() : undefined,
      )
      .on("blur", RequestLogMessage.BlurredList())
      .on("pointerenter", ({ pointerType }) =>
        pointerType === "mouse"
          ? RequestLogMessage.EnteredPointer()
          : undefined,
      )
      .on("pointerleave", RequestLogMessage.LeftPointer())
      .children(
        h.div
          .attr("role", "presentation")
          .style({ height: `${rows.length * ROW_HEIGHT}px` })
          .children(
            h.div
              .attr("role", "presentation")
              .style({ transform: `translateY(${start * ROW_HEIGHT}px)` })
              .children(
                drawn.map((request, index) => {
                  const gone = left.has(request.id);
                  return h.lazy(
                    row,
                    request,
                    rowId(id, request.id),
                    model.now === null
                      ? ""
                      : dated
                        ? formatDate(request.startedAt)
                        : formatClock(request.startedAt),
                    start + index + 1,
                    rows.length,
                    request.id === selectedId,
                    request.durationMs === null
                      ? null
                      : request.durationMs / longest,
                    (request.durationMs ?? 0) >= slowMs,
                    request.durationMs !== null
                      ? formatLatency(request.durationMs)
                      : now === null || gone
                        ? ""
                        : formatElapsed(now - request.startedAt),
                    gone,
                    clickedRow,
                  );
                }),
              ),
          ),
      );
  },
);

const WIDTHS = ["w-3/5", "w-4/5", "w-1/2", "w-2/3"];

const placeholder = <M>(h: Html.H<M>) =>
  h.div
    .class("size-full self-start")
    .attr("role", "status")
    .children(
      h.span.class("sr-only").children("Loading the requests"),
      Array.from({ length: 12 }, (_, index) =>
        h.div
          .class("flex items-center border-b border-border px-4 sm:px-6")
          .style({ height: `${ROW_HEIGHT}px` })
          .children(
            h.span.class(logClass.loading, WIDTHS[index % WIDTHS.length]),
          ),
      ),
    );

/** A live list of requests that does not move while somebody is in it. */
export const RequestLog = RequestLogDef.make({
  init: () => ({
    now: null,
    ...NOT_READING,
    goTo: { row: 0, id: 0 },
  }),
  onPropsChange: (props, before) =>
    props.sort === before.sort && Object.is(props.resetKey, before.resetKey)
      ? undefined
      : RequestLogMessage.ChangedList(),
  update: ($, message) => {
    const { model, props } = $;
    const next = (fields: Partial<Model>) =>
      settle(UiStruct.evolve(model, fields), props);
    const goTo = (row: number) => ({ row, id: model.goTo.id + 1 });
    return RequestLogMessage.match(message, {
      TickedClock: ({ now }) => $.evolve({ now }),
      MovedBox: ({ box }) => {
        const view = viewOf(box, model.view, SIZES);
        return view === model.view ? model : next({ view });
      },
      EnteredPointer: () => next({ pointer: true }),
      LeftPointer: () => next({ pointer: false }),
      FocusedList: () => next({ keyboard: true }),
      BlurredList: () => next({ keyboard: false }),
      ChangedList: () => next({}),
      PressedKey: ({ row: to, id }) =>
        $.set(next({ keyboard: true, goTo: goTo(to) })).emit(
          RequestLogEvents.RequestedSelection({ id }),
        ),
      ClickedNew: () =>
        $.set({ ...model, held: latestOf(props), goTo: goTo(0) }).run(
          // The button goes away, and the focus would go with it.
          HtmlCommand.focus(List, () => Component.noop, {
            preventScroll: true,
          }),
        ),
      ClickedRow: ({ id }) =>
        props.canSelect
          ? $.emit(RequestLogEvents.RequestedSelection({ id }))
          : model,
      PickedSort: ({ sort }) =>
        $.emit(RequestLogEvents.RequestedSort({ sort })),
      ClickedClear: () =>
        $.emit(RequestLogEvents.RequestedClear()).run(
          // This button goes away too.
          HtmlCommand.focus(Title, () => Component.noop, {
            preventScroll: true,
          }),
        ),
      ClickedRetry: () => $.emit(RequestLogEvents.RequestedRetry()),
    });
  },
  subscriptions: ({ props }) => [
    nowWhile(
      props.now === undefined &&
        props.requests.some((each) => each.durationMs === null),
      (now) => RequestLogMessage.TickedClock({ now }),
    ),
  ],
  view: (h, model) => {
    const {
      requests,
      total,
      sort,
      canClearFilters = false,
      loading = false,
      error,
      canRetry = false,
      className,
    } = h.props;
    const { rows, fresh, left } = rowsOf(
      sorted(requests, sort),
      model.held?.list ?? null,
    );
    const empty = rows.length === 0;
    const retry = (variant: "ghost" | "outline") =>
      Button(h, variant === "ghost" ? { variant, size: "text" } : {})
        .on("click", RequestLogMessage.ClickedRetry())
        .children("Try again");
    return h.section
      .class(logClass.root, className)
      .attrs({ "data-brick": "request-log", "aria-label": "Request log" })
      .children(
        h.header.class(panelHead.root, logClass.head).children(
          h.h2
            .ref(Title)
            .class(panelHead.title)
            .attr("tabindex", "-1")
            .children(
              "Request log ",
              error
                ? h.span
                    .class(logClass.failed)
                    .children(
                      empty ? "" : `Not up to date: ${revealHidden(error)}`,
                    )
                : loading
                  ? null
                  : h.span
                      .class(panelHead.note)
                      .children(
                        total === undefined
                          ? formatCount(rows.length)
                          : `${formatCount(rows.length)} of ${formatCount(total)}`,
                      ),
              fresh > 0
                ? Button(h, { variant: "ghost", size: "text" })
                    .class("ml-2")
                    .attr("aria-label", `Show ${formatCount(fresh)} new`)
                    .on("click", RequestLogMessage.ClickedNew())
                    .children(`${formatCount(fresh)} new`)
                : null,
            ),
          error && canRetry && !empty ? retry("ghost") : null,
          canClearFilters && !empty
            ? Button(h, { variant: "ghost", size: "text" })
                .class(logClass.clear)
                .on("click", RequestLogMessage.ClickedClear())
                .children("Clear filters")
            : null,
          Segmented(h, {
            label: "Order",
            value: sort,
            onValueChange: (next) =>
              RequestLogMessage.PickedSort({ sort: next }),
            options: SORTS,
          }),
        ),
        empty
          ? h.div.class("grid flex-1 place-items-center").children(
              error
                ? Notice(h, {
                    alert: true,
                    title: "Could not load the requests",
                    text: error,
                    action: canRetry ? [retry("outline")] : [],
                  })
                : loading
                  ? placeholder(h)
                  : canClearFilters
                    ? Notice(h, {
                        title: "No requests match these filters",
                        action: [
                          Button(h)
                            .on("click", RequestLogMessage.ClickedClear())
                            .children("Clear filters"),
                        ],
                      })
                    : Notice(h, {
                        title: "No requests yet",
                        text: "Call your API, and the request shows up here.",
                      }),
            )
          : list(h, model, rows, left),
      );
  },
});
