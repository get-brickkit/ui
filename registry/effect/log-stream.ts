import { Effect, Queue, Schema, Stream } from "effect";
import { Mount, UiSchema, type View } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  formatClock,
  formatCount,
  markWords,
  plural,
  revealHidden,
} from "../core/format";
import {
  fieldText,
  foldLines,
  headingOf,
  linesAround,
  newestFirst,
  rowText,
  shownLine,
  summaryOf,
  wordsIn,
  type LogLine as Line,
  type LogRow,
} from "../core/logs";
import {
  keepFocus,
  keepPlace,
  measured,
  millisOf,
  momentText,
  NO_GOAL,
  placeRows,
  reachGoal,
  readStream,
  rowsHigh,
  STREAM_AT_REST,
  streamRows,
  topOf,
  watchList,
  type ListBox,
  type ListGoal,
  type StreamReading,
} from "../core/log-stream";
import { streamClass } from "../core/log-stream-styles";
import { rowForKey } from "../core/long-list";
import { LEVEL_TEXT } from "../core/styles";
import { attach } from "./attach";
import { Button } from "./button";
import { LogLine } from "./log-schema";
import { Notice } from "./notice";
import { nowWhile } from "./now";
import { remember } from "./remember";
import { CopyButton, TextBlock } from "./text-block";

export const LogStreamProps = Schema.Struct({
  /** The lines to list, in any order. `findLines` and `showLines` pick them. */
  lines: Schema.Array(LogLine),
  /** Every line there is, also those that the search leaves out. An open line shows what came just before and after it. */
  allLines: Schema.optional(Schema.Array(LogLine)),
  /** The search that picked the lines. Its words are marked. */
  search: Schema.optional(Schema.String),
  /** The line that is open. */
  openId: Schema.optional(Schema.NullOr(Schema.String)),
  /** Lets somebody open a line, which sends `RequestedOpen`. Without it the list only shows. */
  canOpen: Schema.optional(Schema.Boolean),
  /** Lets somebody press the value of a field, which sends `RequestedPick`. */
  canPick: Schema.optional(Schema.Boolean),
  /** Pass your filters here. When they change, a list that holds still shows the new result at once. */
  resetKey: Schema.optional(Schema.Unknown),
  /** Adds a button to take the search away, which sends `RequestedClear`. Leave it out when there is none. */
  canClearSearch: Schema.optional(Schema.Boolean),
  /** Shows a placeholder while the lines load. */
  loading: Schema.optional(Schema.Boolean),
  /** Says why the lines could not be loaded. Lines you still pass stay in view. */
  error: Schema.optional(Schema.NullOr(Schema.String)),
  /** Adds a button to load them again, which sends `RequestedRetry`. */
  canRetry: Schema.optional(Schema.Boolean),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});
type Props = typeof LogStreamProps.Type;

export const LogStreamEvents = UiSchema.TaggedEnum({
  /** Somebody opened a line. Null when they closed it. */
  RequestedOpen: { id: Schema.NullOr(Schema.String) },
  /** Somebody pressed the value of a field. `searchFor` makes a search of it. */
  RequestedPick: { name: Schema.String, value: Schema.String },
  /** Somebody wants to take the search away. */
  RequestedClear: {},
  /** Somebody wants to load the lines again. */
  RequestedRetry: {},
});

const Box: Schema.Codec<ListBox> = Schema.Struct({
  top: Schema.Number,
  height: Schema.Number,
  row: Schema.Number,
  openHeight: Schema.Number,
});

const LogStreamMessage = UiSchema.TaggedEnum({
  TickedClock: { now: Schema.Number },
  MovedBox: { box: Box },
  EnteredPointer: {},
  LeftPointer: {},
  FocusedRow: { index: Schema.Number, visible: Schema.Boolean },
  BlurredRow: {},
  ClickedMore: {},
  /** A key that goes to another row. */
  PressedKey: { row: Schema.Number },
  PressedEscape: {},
  ClickedRow: { index: Schema.Number },
  ClickedNew: {},
  ChangedList: { other: Schema.Boolean },
  PickedField: { name: Schema.String, value: Schema.String },
  ClickedClear: {},
  ClickedRetry: {},
});

const goalFields = {
  id: Schema.Number,
  top: Schema.Boolean,
  by: Schema.Number,
  focus: Schema.NullOr(Schema.Number),
};

const LogStreamModel = Schema.Struct({
  now: Schema.NullOr(Schema.Number),
  view: Schema.Struct({ first: Schema.Number, count: Schema.Number }),
  pointer: Schema.Boolean,
  keyboard: Schema.Boolean,
  held: Schema.NullOr(
    Schema.Struct({
      list: Schema.Array(LogLine),
      all: Schema.Array(LogLine),
      resetKey: Schema.Unknown,
    }),
  ),
  seen: Schema.Number,
  resetKey: Schema.Unknown,
  row: Schema.Number,
  openHeight: Schema.Number,
  limit: Schema.Number,
  /** The row that has the focus. */
  focusedKey: Schema.NullOr(Schema.String),
  goal: Schema.Struct(goalFields),
});
type Model = typeof LogStreamModel.Type;

/** Says where the list is and how tall its rows are, and goes where it is told. */
const FollowList = Mount.makeStream(
  "FollowLines",
  { args: goalFields },
  (node: HTMLElement, first, changes) =>
    Stream.callback<ListBox>(
      Effect.fnUntraced(function* (queue) {
        yield* Effect.acquireRelease(
          Effect.sync(() =>
            watchList(node, (box) => Queue.offerUnsafe(queue, box)),
          ),
          (stop) => Effect.sync(stop),
        );
        yield* Stream.runForEach(changes, (goal) =>
          Effect.sync(() => {
            if (goal.id !== first.id) reachGoal(node, goal);
          }),
        ).pipe(Effect.forkScoped);
      }),
    ),
);
const KeepFocus = attach("KeepFocus", keepFocus);

const sorted = remember(newestFirst);
const rowsOf = remember(streamRows);
const aroundOf = remember((line: Line, all: readonly Line[]) =>
  linesAround(all, line),
);

const latestOf = ({ lines, allLines = lines, resetKey }: Props) => ({
  list: sorted(lines),
  all: allLines,
  resetKey,
});
const shownIn = (model: Model, { lines, openId = null }: Props) =>
  rowsOf(sorted(lines), model.held?.list ?? null, openId, model.limit);

const focusedIn = ({ focusedKey }: Model, rows: readonly LogRow[]) =>
  focusedKey === null ? -1 : rows.findIndex(({ key }) => key === focusedKey);

/** Holds on to the lines while somebody reads them. */
const settle = (model: Model, props: Props): Model => {
  const reading = readStream(
    model,
    latestOf(props),
    (props.openId ?? null) !== null,
  );
  return reading === model ? model : { ...model, ...reading };
};

const LogStreamDef = Html.component({
  name: "LogStream",
  props: LogStreamProps,
  model: LogStreamModel,
  message: LogStreamMessage,
  events: LogStreamEvents,
  /** What else to do with the open line, such as a link to its trace. */
  slots: ["actions"],
  restore: false,
});

const marked = <M>(h: Html.H<M>, text: string, search: string) =>
  markWords(text, wordsIn(search)).map((piece, index) =>
    piece.found
      ? h.mark.key(String(index)).class(streamClass.mark).children(piece.text)
      : piece.text,
  );

/** One line, drawn again only when something in it changed. */
const rowButton = <M>(
  h: Html.H<M>,
  line: Line,
  times: number,
  index: number,
  time: string,
  search: string,
  open: boolean,
  canOpen: boolean,
  fresh: boolean,
  /** Tab goes to one row, and the arrow keys to the others. */
  isStop: boolean,
  length: number,
  /** How many rows are in view, for the keys that go by a page. */
  count: number,
  say: {
    readonly clicked: (index: number) => M;
    readonly keyed: (row: number) => M;
    readonly escaped: M;
    readonly focused: (index: number, visible: boolean) => M;
    readonly blurred: M;
  },
) => {
  const { message, service } = shownLine(line);
  return h.button
    .key("row")
    .class(streamClass.row, fresh && streamClass.fresh)
    .attrs({
      type: "button",
      "data-line": String(index),
      tabindex: isStop ? "0" : "-1",
      "aria-expanded": canOpen ? `${open}` : undefined,
    })
    .on("click", () => (canOpen ? say.clicked(index) : undefined))
    .on(
      "keydown",
      ({ key, meta, alt, ctrl, shift }) => {
        if (meta || alt || ctrl || shift) return undefined;
        if (key === "Escape" && open) return say.escaped;
        const to = rowForKey(key, index, length, { first: 0, count });
        // At an end the key is somebody else's, like a search above.
        return to === null || to === index ? undefined : say.keyed(to);
      },
      { preventDefault: true },
    )
    .on("focus", ({ focusVisible }) => say.focused(index, focusVisible))
    .on("blur", say.blurred)
    .children(
      h.span
        .key("time")
        .class(streamClass.time)
        .children(
          time,
          time
            ? h.span.class(streamClass.part).children(millisOf(line.at))
            : null,
        ),
      " ",
      h.span.key("level").class(LEVEL_TEXT[line.level]).children(line.level),
      " ",
      h.span
        .key("service")
        .class(streamClass.service)
        .children(rowText(service)),
      " ",
      h.span
        .key("message")
        .class(streamClass.message, line.level === "debug" && streamClass.calm)
        .children(
          marked(h, rowText(message), search),
          open
            ? null
            : h.span
                .key("summary")
                .class(streamClass.summary)
                .children(marked(h, ` ${summaryOf(line).join("  ")}`, search)),
        ),
      times > 1
        ? h.span
            .key("times")
            .class(streamClass.times)
            .children(`${formatCount(times)} times`)
        : null,
    );
};
const SAY = {
  clicked: (index: number) => LogStreamMessage.ClickedRow({ index }),
  keyed: (row: number) => LogStreamMessage.PressedKey({ row }),
  escaped: LogStreamMessage.PressedEscape(),
  focused: (index: number, visible: boolean) =>
    LogStreamMessage.FocusedRow({ index, visible }),
  blurred: LogStreamMessage.BlurredRow(),
};

const opened = LogStreamDef.fragment((h, model: Model, row: LogRow) => {
  const { line, times, firstAt } = row;
  const { lines, allLines = lines, canPick = false } = h.props;
  const { heading, rest } = headingOf(line);
  const { service, fields } = shownLine(line);
  const near = aroundOf(line, model.held?.all ?? allLines);
  const time = (at: number) => (model.now === null ? "" : momentText(at));
  const fact = <Child extends View.Children<typeof LogStreamMessage.Type>>(
    name: string,
    value: Child,
    key = name,
  ) =>
    h.div
      .key(key)
      .class(streamClass.fact)
      .children(
        h.dt.key("name").class(streamClass.name).children(name),
        h.dd.key("value").class(streamClass.value).children(value),
      );
  const pick = (name: string, text: string) =>
    canPick
      ? h.button
          .class(streamClass.pick)
          .attrs({ type: "button", title: "Show only these" })
          .on("click", LogStreamMessage.PickedField({ name, value: text }))
          .children(fieldText(text) || "Empty")
      : fieldText(text) || "Empty";
  return h.div
    .key(`open ${line.id}`)
    .class(streamClass.open)
    .attr("data-open", "")
    .children(
      h.div
        .key("heading")
        .class(streamClass.wide)
        .children(
          h.h3.class(streamClass.heading).children(heading),
          rest === null
            ? null
            : TextBlock(h, {
                key: `text ${line.id}`,
                props: { title: "All of it", text: rest },
              }),
        ),
      h.dl
        .key("facts")
        .class(streamClass.facts)
        .children(
          fact("time", [time(line.at)], "at"),
          times > 1 ? fact("first time", [time(firstAt)], "first at") : null,
          service ? fact("service", [pick("service", service)], "from") : null,
          fields.map(({ name, text }, index) =>
            fact(name, [pick(name, text)], `field ${index}`),
          ),
        ),
      h.div
        .key("near")
        .class(streamClass.near)
        .children(
          near.length > 0
            ? h.h4
                .key("title")
                .class(streamClass.nearTitle)
                .children("Just before and after")
            : null,
          h.ul.key("lines").children(
            near.map((each) => {
              const { message, service: from } = shownLine(each.line);
              return h.li
                .key(each.line.id)
                .class(streamClass.nearLine)
                .attr(
                  "aria-current",
                  each.line.id === line.id ? "true" : undefined,
                )
                .children(
                  h.span.key("offset").children(each.offset),
                  h.span
                    .key("text")
                    .class("truncate")
                    .children(rowText(from ? `${from}  ${message}` : message)),
                );
            }),
          ),
          h.div
            .key("actions")
            .class(streamClass.actions)
            .children(
              h.slots.actions,
              CopyButton(h, {
                key: `copy ${line.id}`,
                props: {
                  text: JSON.stringify(line, null, 2),
                  label: "Copy as JSON",
                  word: "Copy as JSON",
                },
              }),
            ),
        ),
    );
});

const list = LogStreamDef.fragment((h, model: Model) => {
  const { search = "", canOpen = false } = h.props;
  const { rows, open, left } = shownIn(model, h.props);
  const { openHeight } = model;
  const { start, drawn, tabStop } = placeRows(
    model,
    rows.length,
    open,
    focusedIn(model, rows),
  );
  const drawRow = ({ index, apart }: (typeof drawn)[number]) => {
    const row = rows[index]!;
    return h.div
      .key(row.key)
      .class(
        apart ? streamClass.apart : streamClass.item,
        index === open && streamClass.opened,
      )
      .style(apart ? { top: topOf(index, open, openHeight) } : {})
      .attrs({
        role: "listitem",
        "aria-posinset": String(index + 1),
        "aria-setsize": String(rows.length),
      })
      .children(
        h.lazy(
          rowButton,
          row.line,
          row.times,
          index,
          model.now === null ? "" : formatClock(row.line.at),
          search,
          index === open,
          canOpen,
          row.line.at > model.seen,
          index === tabStop,
          rows.length,
          model.view.count,
          SAY,
        ),
        index === open ? opened(h, model, row) : null,
      );
  };
  return h.div
    .key("list")
    .class(streamClass.list)
    .onMount(
      FollowList(model.goal).pipe(
        Mount.map((box) => LogStreamMessage.MovedBox({ box })),
      ),
    )
    .on(
      "keydown",
      // From inside of what is open.
      ({ key }) =>
        key === "Escape" && open >= 0
          ? LogStreamMessage.PressedEscape()
          : undefined,
      { preventDefault: true },
    )
    .children(
      h.div
        .class(streamClass.all)
        .attrs({ role: "list", "aria-label": "Lines" })
        .style({
          height: rowsHigh(rows.length, open < 0 ? 0 : openHeight),
          paddingTop: topOf(start, open, openHeight),
        })
        .children(drawn.map(drawRow)),
      left > 0
        ? h.div
            .key("more")
            .class(streamClass.more)
            .children(
              Button(h, { variant: "ghost", size: "text" })
                .on("click", LogStreamMessage.ClickedMore())
                .children(`Show more of the ${plural(left, "line")} left`),
            )
        : null,
    );
});

const WIDTHS = ["w-3/5", "w-4/5", "w-1/2", "w-2/3"];

const placeholder = <M>(h: Html.H<M>) =>
  h.div
    .class(streamClass.list, "size-full")
    .attr("role", "status")
    .children(
      h.span.class("sr-only").children("Loading the lines"),
      Array.from({ length: 12 }, (_, index) =>
        h.div
          .key(String(index))
          .class(streamClass.waiting)
          .children(
            h.span.class(streamClass.loading, WIDTHS[index % WIDTHS.length]),
          ),
      ),
    );

/** Log lines as they come in, newest first. It does not move while somebody reads. */
export const LogStream = LogStreamDef.make({
  init: () => ({
    now: null,
    ...STREAM_AT_REST,
    focusedKey: null,
    goal: NO_GOAL,
  }),
  onPropsChange: (props, before) => {
    const other = !Object.is(props.resetKey, before.resetKey);
    return other || props.openId !== before.openId
      ? LogStreamMessage.ChangedList({ other })
      : undefined;
  },
  update: ($, message) => {
    const { model, props } = $;
    const next = (fields: Partial<StreamReading & Model>) =>
      settle({ ...model, ...fields }, props);
    const goal = (to: Partial<ListGoal>) => ({
      goal: { ...NO_GOAL, ...to, id: model.goal.id + 1 },
    });
    const { rows, open } = shownIn(model, props);
    return LogStreamMessage.match(message, {
      TickedClock: ({ now }) => $.set({ ...model, now }),
      MovedBox: ({ box }) => {
        const reading = measured(model, box, open);
        return reading === model ? model : next(reading);
      },
      EnteredPointer: () => next({ pointer: true }),
      LeftPointer: () => next({ pointer: false }),
      FocusedRow: ({ index, visible }) =>
        next({
          focusedKey: rows[index]?.key ?? null,
          keyboard: visible || model.keyboard,
        }),
      BlurredRow: () => next({ focusedKey: null, keyboard: false }),
      PressedKey: ({ row }) =>
        next({
          focusedKey: rows[row]!.key,
          ...goal({ focus: row }),
        }),
      PressedEscape: () =>
        open < 0
          ? model
          : $.set(
              next({
                focusedKey: rows[open]!.key,
                keyboard: true,
                ...goal({ focus: open }),
              }),
            ).emit(LogStreamEvents.RequestedOpen({ id: null })),
      ClickedRow: ({ index }) =>
        index === open
          ? $.emit(LogStreamEvents.RequestedOpen({ id: null }))
          : $.set({
              ...model,
              ...goal({ by: keepPlace(index, model, open) }),
            }).emit(
              LogStreamEvents.RequestedOpen({ id: rows[index]!.line.id }),
            ),
      ClickedNew: () => {
        const held = latestOf(props);
        const step = $.set({
          ...model,
          held,
          focusedKey: foldLines(held.list)[0]?.key ?? null,
          // The button goes away, and the focus would go with it.
          ...goal({ top: true, focus: 0 }),
        });
        return open < 0
          ? step
          : step.emit(LogStreamEvents.RequestedOpen({ id: null }));
      },
      ClickedMore: () => next({ limit: rows.length * 2 }),
      ChangedList: ({ other }) =>
        // Another search starts at its top.
        next(other ? goal({ top: true }) : {}),
      PickedField: ({ name, value }) =>
        $.emit(LogStreamEvents.RequestedPick({ name, value })),
      ClickedClear: () => $.emit(LogStreamEvents.RequestedClear()),
      ClickedRetry: () => $.emit(LogStreamEvents.RequestedRetry()),
    });
  },
  // Once, because only a browser knows what time a moment is there.
  subscriptions: () => [
    nowWhile(false, (now) => LogStreamMessage.TickedClock({ now })),
  ],
  view: (h, model) => {
    const {
      canClearSearch = false,
      loading = false,
      error,
      canRetry = false,
      className,
    } = h.props;
    const { rows, fresh } = shownIn(model, h.props);
    const empty = rows.length === 0;
    const retry = (variant: "ghost" | "outline") =>
      Button(h, variant === "ghost" ? { variant, size: "text" } : {})
        .on("click", LogStreamMessage.ClickedRetry())
        .children("Try again");
    return (
      h.section
        .class(streamClass.root, className)
        .attrs({
          "data-brick": "log-stream",
          "aria-label": "Log lines",
          tabindex: "-1",
        })
        .onMount(KeepFocus())
        // All of it, because the button for the new lines is over the list.
        .on("pointerenter", ({ pointerType }) =>
          pointerType === "mouse"
            ? LogStreamMessage.EnteredPointer()
            : undefined,
        )
        .on("pointerleave", LogStreamMessage.LeftPointer())
        .children(
          h.div
            .key("over")
            .class(streamClass.over)
            .children(
              error && !empty
                ? h.p
                    .key("stale")
                    .class(streamClass.stale)
                    .attr("role", "alert")
                    .children(
                      `Not up to date: ${revealHidden(error)} `,
                      canRetry ? retry("ghost") : null,
                    )
                : null,
              fresh > 0
                ? h.button
                    .key("fresh")
                    .class(streamClass.fresher)
                    .attr("type", "button")
                    .on("click", LogStreamMessage.ClickedNew())
                    .children(plural(fresh, "new line"))
                : null,
            ),
          empty
            ? h.div
                .key("empty")
                .class(streamClass.none)
                .children(
                  error
                    ? Notice(h, {
                        alert: true,
                        title: "Could not load the lines",
                        text: error,
                        action: canRetry ? [retry("outline")] : [],
                      })
                    : loading
                      ? placeholder(h)
                      : canClearSearch
                        ? Notice(h, {
                            title: "No line matches",
                            action: [
                              Button(h)
                                .on("click", LogStreamMessage.ClickedClear())
                                .children("Clear the search"),
                            ],
                          })
                        : Notice(h, {
                            title: "No lines yet",
                            text: "What your services log shows up here.",
                          }),
                )
            : list(h, model),
        )
    );
  },
});
