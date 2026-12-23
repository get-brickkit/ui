import { Effect, Queue, Schema, Stream } from "effect";
import { Mount, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { plural, revealHidden } from "../core/format";
import { walkServices } from "../core/service-list";
import {
  DENSE_DAYS,
  serviceClass,
  STATE_NAME,
  STATE_SQUARE,
  STATE_TEXT,
} from "../core/service-list-styles";
import {
  dayForKey,
  dayText,
  downShare,
  keepOrder,
  sortServices,
  stateAt,
  stateWord,
  uptimeText,
  type KnownState,
  type Service as Watched,
  type UptimeDay as Day,
} from "../core/uptime";
import { bucketAt, placeIn } from "../core/window";
import { attach } from "./attach";
import { Button } from "./button";
import { Notice } from "./notice";
import { nowWhile } from "./now";
import { Service } from "./uptime-schema";

export const ServiceListProps = Schema.Struct({
  /** The services, in your order. The ones in trouble come first by themselves. */
  services: Schema.Array(Service),
  /** The service that is open. */
  openId: Schema.optional(Schema.NullOr(Schema.String)),
  /** Lets somebody open a service, which sends `RequestedOpen`. Without it the list only shows. */
  canOpen: Schema.optional(Schema.Boolean),
  /** The heading. */
  title: Schema.optional(Schema.String),
  /** Shows a placeholder while the services load. */
  loading: Schema.optional(Schema.Boolean),
  /** Says why the services could not be loaded. */
  error: Schema.optional(Schema.NullOr(Schema.String)),
  /** Adds a button to load them again, which sends `RequestedRetry`. */
  canRetry: Schema.optional(Schema.Boolean),
  /** The time to measure against, in place of the clock. For tests and still pictures. */
  now: Schema.optional(Schema.Number),
  /** Classes for the outer box, for its size or to take its frame away. */
  className: Schema.optional(Schema.String),
});
type Props = typeof ServiceListProps.Type;

export const ServiceListEvents = UiSchema.TaggedEnum({
  /** Somebody opened a service. Null when they closed it. */
  RequestedOpen: { id: Schema.NullOr(Schema.String) },
  /** Somebody wants to load the services again. */
  RequestedRetry: {},
});

const Reading = Schema.Struct({ id: Schema.String, day: Schema.Number });
const ServiceListMessage = UiSchema.TaggedEnum({
  TickedClock: { now: Schema.Number },
  EnteredPointer: {},
  LeftPointer: {},
  /** The keys are in the list, on the days of a service or on its name. */
  FocusedInside: { reading: Schema.NullOr(Reading) },
  LeftFocus: {},
  /** The day of a service to read out, or null for none. */
  ReadDay: { reading: Schema.NullOr(Reading) },
  PressedService: { id: Schema.String },
  ClickedRetry: {},
});

const ServiceListModel = Schema.Struct({
  now: Schema.NullOr(Schema.Number),
  reading: Schema.NullOr(Reading),
  pointer: Schema.Boolean,
  keyboard: Schema.Boolean,
  /** The order while somebody is in the list. */
  held: Schema.NullOr(Schema.Array(Schema.String)),
});
type Model = typeof ServiceListModel.Type;

const FollowKeys = attach("FollowServiceKeys", walkServices);

const Touch = Schema.Struct({
  day: Schema.NullOr(Schema.Number),
  press: Schema.Boolean,
});
const FollowDays = Mount.makeStream(
  "FollowDays",
  { args: { count: Schema.Number } },
  (node: HTMLElement, first, changes) =>
    Stream.callback<typeof Touch.Type>(
      Effect.fnUntraced(function* (queue) {
        let { count } = first;
        const listen = (event: PointerEvent) => {
          const mouse = event.pointerType === "mouse";
          if (event.type === "click") {
            // A finger is here for the days. A mouse has read them already.
            if (mouse) Queue.offerUnsafe(queue, { day: null, press: true });
            return;
          }
          // A finger that only touches reads a day. Moving up or down scrolls.
          if (!mouse && event.type === "pointerleave") return;
          const at = placeIn(
            node.getBoundingClientRect(),
            event.clientX,
            count,
          );
          Queue.offerUnsafe(queue, {
            day: /leave|cancel/.test(event.type) ? null : bucketAt(at, count),
            press: false,
          });
        };
        const events = [
          "pointerdown",
          "pointermove",
          "pointerleave",
          "pointercancel",
          "click",
        ] as const;
        yield* Effect.acquireRelease(
          Effect.sync(() =>
            events.forEach((name) =>
              node.addEventListener(name, listen as EventListener),
            ),
          ),
          () =>
            Effect.sync(() =>
              events.forEach((name) =>
                node.removeEventListener(name, listen as EventListener),
              ),
            ),
        );
        yield* Stream.runForEach(changes, (next) =>
          Effect.sync(() => ({ count } = next)),
        ).pipe(Effect.forkScoped);
      }),
    ),
);

const ServiceListDef = Html.component({
  name: "ServiceList",
  props: ServiceListProps,
  model: ServiceListModel,
  message: ServiceListMessage,
  events: ServiceListEvents,
  /** What to show under the service that is open, such as its response chart. */
  slots: ["detail"],
  restore: false,
});

const nowIn = (model: Model, props: Props) => props.now ?? model.now;
const shownIn = (model: Model, props: Props) => {
  const sorted = sortServices(props.services, nowIn(model, props));
  return model.held ? keepOrder(sorted, model.held) : sorted;
};
/** What somebody is about to press stays where it is. */
const settle = (model: Model, props: Props): Model => {
  const isIn = model.pointer || model.keyboard;
  if (isIn === (model.held !== null)) return model;
  const held = isIn ? shownIn(model, props).map(({ id }) => id) : null;
  return { ...model, held };
};

const nameOf = <M>(h: Html.H<M>, state: KnownState, name: string) => [
  h.i
    .key("state")
    .class(serviceClass.square, STATE_SQUARE[state])
    .attr("aria-hidden", "true"),
  h.span.key("name").class(serviceClass.nameText).children(name),
];

const dayOf = <M>(h: Html.H<M>, day: Day, active: boolean) => {
  const down = downShare(day);
  return h.i
    .key(String(day.at))
    .class(serviceClass.day)
    .attrs({
      "aria-hidden": "true",
      "data-active": active ? "true" : undefined,
    })
    .children(
      down === null
        ? h.u.key("none").class(serviceClass.notChecked)
        : [
            down > 0
              ? h.u
                  .key("down")
                  .class(serviceClass.downPart)
                  .style({ height: `${down * 100}%` })
              : null,
            h.u.key("up").class(serviceClass.upPart),
          ],
    );
};

const row = ServiceListDef.fragment(
  (
    h,
    service: Watched,
    state: KnownState,
    open: boolean,
    day: number | null,
  ) => {
    const { canOpen = false } = h.props;
    const { id, days } = service;
    const name = revealHidden(service.name);
    const uptime = uptimeText(days);
    const last = days.length - 1;
    const shown = day === null ? undefined : days[day];
    const press = ServiceListMessage.PressedService({ id });
    const read = (at: number | null) =>
      ServiceListMessage.ReadDay({
        reading: at === null ? null : { id, day: at },
      });
    return h.div
      .key("row")
      .class(serviceClass.row)
      .attrs({
        "data-open": open ? "true" : undefined,
        "data-reading": day === null ? undefined : "true",
      })
      .children(
        h.div
          .key("names")
          .class(serviceClass.names)
          .children(
            h.h3
              .key("name")
              .class(serviceClass.name, STATE_NAME[state])
              .children(
                canOpen
                  ? h.button
                      .class(serviceClass.open)
                      .attrs({
                        type: "button",
                        "data-service": "",
                        "aria-expanded": `${open}`,
                      })
                      .on("click", press)
                      .on("focus", ({ focusVisible }) =>
                        focusVisible
                          ? ServiceListMessage.FocusedInside({ reading: null })
                          : undefined,
                      )
                      .children(nameOf(h, state, name))
                  : h.span
                      .class("flex items-center gap-2.25")
                      .children(nameOf(h, state, name)),
              ),
            h.span
              .key("address")
              .class(serviceClass.address, serviceClass.addressWide)
              .children(revealHidden(service.address ?? "")),
            h.span
              .key("day")
              .class(serviceClass.address, serviceClass.dayNarrow)
              .attr("aria-hidden", "true")
              .children(shown ? dayText(shown, day === last) : null),
          ),
        days.length > 0
          ? h.div
              .key("days")
              .class(serviceClass.days)
              .attrs({
                role: "slider",
                "data-dense": days.length > DENSE_DAYS ? "true" : undefined,
                tabindex: "0",
                "aria-label": `Days of ${name}`,
                "aria-valuemin": "1",
                "aria-valuemax": String(days.length),
                "aria-valuenow": String((day ?? last) + 1),
                "aria-valuetext": dayText(
                  days[day ?? last]!,
                  (day ?? last) === last,
                ),
              })
              .onMount(
                FollowDays({ count: days.length }).pipe(
                  Mount.map((touch) => (touch.press ? press : read(touch.day))),
                ),
              )
              .on(
                "keydown",
                ({ key, alt, ctrl, meta }) => {
                  if (alt || ctrl || meta) return undefined;
                  if (key === "Enter" || key === " ") return press;
                  const to = dayForKey(key, day ?? last, days.length);
                  return to === null ? undefined : read(to);
                },
                { preventDefault: true },
              )
              .on("focus", ({ focusVisible }) =>
                focusVisible
                  ? ServiceListMessage.FocusedInside({
                      reading: { id, day: last },
                    })
                  : undefined,
              )
              .on("blur", ServiceListMessage.ReadDay({ reading: null }))
              .children(days.map((each, at) => h.lazy(dayOf, each, at === day)))
          : h.span.key("days"),
        h.div
          .key("numbers")
          .class(serviceClass.numbers)
          .children(
            h.span
              .key("uptime")
              .class(serviceClass.uptime)
              .children(
                uptime === null
                  ? [
                      h.span.attr("aria-hidden", "true").children("–"),
                      h.span.class("sr-only").children("Uptime not known"),
                    ]
                  : uptime,
              ),
            " ",
            h.span
              .key("state")
              .class(serviceClass.state, STATE_TEXT[state])
              .children(stateWord(state, service.durationMs)),
          ),
      );
  },
);

const placeholder = <M>(h: Html.H<M>) =>
  h.div
    .key("loading")
    .attr("role", "status")
    .children(
      h.span.class("sr-only").children("Loading the services"),
      Array.from({ length: 5 }, (_, index) =>
        h.div
          .key(String(index))
          .class(serviceClass.waiting)
          .children(
            h.span.key("name").class(serviceClass.loadingName),
            h.span.key("days").class(serviceClass.loading),
          ),
      ),
    );

/** The services with their last days, uptime and state. */
export const ServiceList = ServiceListDef.make({
  init: () => ({
    now: null,
    reading: null,
    pointer: false,
    keyboard: false,
    held: null,
  }),
  update: ($, message) => {
    const { model, props } = $;
    const next = (fields: Partial<Model>) =>
      settle({ ...model, ...fields }, props);
    return ServiceListMessage.match(message, {
      TickedClock: ({ now }) => $.set({ ...model, now }),
      EnteredPointer: () => next({ pointer: true }),
      LeftPointer: () => next({ pointer: false }),
      FocusedInside: ({ reading }) => next({ keyboard: true, reading }),
      LeftFocus: () => next({ keyboard: false }),
      ReadDay: ({ reading }) => $.set({ ...model, reading }),
      PressedService: ({ id }) =>
        props.canOpen
          ? $.emit(
              ServiceListEvents.RequestedOpen({
                id: props.openId === id ? null : id,
              }),
            )
          : model,
      ClickedRetry: () => $.emit(ServiceListEvents.RequestedRetry()),
    });
  },
  subscriptions: ({ props }) => [
    props.now === undefined &&
      nowWhile(true, (now) => ServiceListMessage.TickedClock({ now })),
  ],
  view: (h, model) => {
    const {
      services,
      openId = null,
      title = "Services",
      loading = false,
      error,
      canRetry = false,
      className,
    } = h.props;
    const now = nowIn(model, h.props);
    const shown = shownIn(model, h.props);
    const { reading } = model;
    const read = shown.find(({ id }) => id === reading?.id);
    const day = read?.days[reading!.day];
    const count = Math.max(0, ...services.map(({ days }) => days.length));
    return h.section
      .class(serviceClass.root, className)
      .attrs({ "data-brick": "service-list", "aria-label": title })
      .onMount(FollowKeys())
      .on("pointerenter", ({ pointerType }) =>
        pointerType === "mouse"
          ? ServiceListMessage.EnteredPointer()
          : undefined,
      )
      .on("pointerleave", ServiceListMessage.LeftPointer())
      .on("focusout", ({ within }) =>
        within ? undefined : ServiceListMessage.LeftFocus(),
      )
      .children(
        h.header
          .key("head")
          .class(serviceClass.head)
          .children(
            h.h2.key("title").class(serviceClass.title).children(title),
            count > 0 && !loading && !error
              ? h.p
                  .key("reads")
                  .class(serviceClass.reads)
                  .attr("aria-hidden", day ? "true" : undefined)
                  .children(
                    day
                      ? dayText(day, reading!.day === read!.days.length - 1)
                      : `The last ${plural(count, "day")}`,
                  )
              : null,
          ),
        error
          ? Notice(h, {
              alert: true,
              title: "Could not load the services",
              text: error,
              action: canRetry
                ? [
                    Button(h)
                      .on("click", ServiceListMessage.ClickedRetry())
                      .children("Try again"),
                  ]
                : [],
            })
          : loading
            ? placeholder(h)
            : shown.length === 0
              ? Notice(h, {
                  title: "No services yet",
                  text: "Add one, and its days fill up.",
                })
              : h.ul.key("services").children(
                  shown.map((service) => {
                    const isOpen = service.id === openId;
                    return h.li
                      .key(service.id)
                      .class(serviceClass.item, isOpen && serviceClass.opened)
                      .children(
                        row(
                          h,
                          service,
                          stateAt(service, now),
                          isOpen,
                          // Fewer days can come in while one is read.
                          reading?.id === service.id &&
                            reading.day < service.days.length
                            ? reading.day
                            : null,
                        ),
                        isOpen
                          ? h.div
                              .key("detail")
                              .class(serviceClass.detail)
                              .children(h.slots.detail)
                          : null,
                      );
                  }),
                ),
      );
  },
});
