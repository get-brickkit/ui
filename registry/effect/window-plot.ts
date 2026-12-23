import { Effect, Queue, Schema, Stream } from "effect";
import { Mount } from "effect/ui";
import type { Html } from "effect/ui/html";
import { DENSE, MANY, plotClass } from "../core/chart-styles";
import { hatched } from "../core/dither";
import {
  EDGE_LABEL,
  edgeText,
  followPlot,
  placeIn,
  readWindow,
  type PlotChart,
  type PlotGesture,
  type PlotInput,
  type PlotState,
  type TimeBucket,
  type WindowEdge,
} from "../core/window";

/** Reports pointers as places on the bars, and keeps a press to itself. */
const FollowPointer = Mount.makeStream(
  "FollowPointer",
  { args: { count: Schema.Number, canChoose: Schema.Boolean } },
  (node: HTMLElement, first, changes) =>
    Stream.callback<PlotGesture>(
      Effect.fnUntraced(function* (queue) {
        let { count, canChoose } = first;
        const listen = (event: PointerEvent) => {
          const type = event.type.replace("pointer", "") as PlotGesture["type"];
          if (count === 0) return;
          if (type === "down") {
            if (!canChoose || event.button !== 0) return;
            node.setPointerCapture(event.pointerId);
          }
          if (type === "up" && event.pointerType !== "mouse") {
            // Now, and not after the tap, when it would put the readout away again.
            node.querySelector<HTMLElement>(":focus")?.blur();
          }
          const { edge } = (event.target as HTMLElement).dataset;
          Queue.offerUnsafe(queue, {
            type,
            at: placeIn(node.getBoundingClientRect(), event.clientX, count),
            mouse: event.pointerType === "mouse",
            edge: (edge as WindowEdge | undefined) ?? null,
          });
        };
        const events = [
          "pointerdown",
          "pointermove",
          "pointerup",
          "pointercancel",
          "pointerleave",
        ] as const;
        yield* Effect.acquireRelease(
          Effect.sync(() =>
            events.forEach((name) => node.addEventListener(name, listen)),
          ),
          () =>
            Effect.sync(() =>
              events.forEach((name) => node.removeEventListener(name, listen)),
            ),
        );
        yield* Stream.runForEach(changes, (next) =>
          Effect.sync(() => ({ count, canChoose } = next)),
        ).pipe(Effect.forkScoped);
      }),
    ),
);

const percent = (part: number, whole: number) => `${(part / whole) * 100}%`;

/** The bars of a chart over time, and the window in them. */
export function windowPlot<M, Bucket extends TimeBucket, Ref>(
  h: Html.H<M>,
  options: {
    readonly chart: PlotChart<Bucket>;
    readonly state: PlotState<Bucket>;
    /** Without it the chart only shows. */
    readonly canChoose: boolean;
    /** The counts to draw from the top of a bar to its foot, each with its classes. */
    readonly stack: ReadonlyArray<
      readonly [count: keyof Bucket & string, bar: string]
    >;
    /** The count that is as high as the chart. */
    readonly top: number;
    /** A bucket in words. */
    readonly textOf: (bucket: Bucket) => string;
    readonly time: (at: number) => string;
    /** What to say when there is nothing to draw. */
    readonly empty: string | null;
    readonly className: string;
    /** For the end of the window, which gets the focus when the window is cleared. */
    readonly endRef: Ref;
    readonly onInput: (input: PlotInput) => M;
  },
) {
  const { chart, state, canChoose, stack, top, onInput } = options;
  const { bucketMs, window } = chart;
  const buckets = state.pressed ?? chart.buckets;
  const view = readWindow(buckets, bucketMs, window);
  const { count, start, end } = view;

  const thumb = (edge: WindowEdge) => {
    const at = edge === "start" ? start : end;
    const slider = h.div.key(edge);
    return (edge === "end" ? slider.ref(options.endRef as never) : slider)
      .class(plotClass.thumb)
      .style({ left: percent(at, count) })
      .attrs({
        role: "slider",
        tabindex: "0",
        "aria-label": EDGE_LABEL[edge],
        "aria-valuemin": "0",
        "aria-valuemax": String(count),
        "aria-valuenow": String(at),
        "aria-valuetext": edgeText(
          edge,
          buckets,
          bucketMs,
          view,
          options.time,
          options.textOf,
        ),
        "data-edge": edge,
        "data-idle": window === null || view.outside ? "true" : undefined,
      })
      .on(
        "keydown",
        ({ key, alt, ctrl, meta }) => {
          // Alt and Left is the way back in the browser.
          if (alt || ctrl || meta) return undefined;
          const input = { type: "key", edge, key } as const;
          return followPlot(state, input, chart) ? onInput(input) : undefined;
        },
        { preventDefault: true },
      )
      .on("focus", ({ focusVisible }) =>
        focusVisible ? onInput({ type: "focus", edge }) : undefined,
      )
      .on("blur", onInput({ type: "blur" }));
  };

  return h.div
    .key("bars")
    .class(plotClass.root, !canChoose && plotClass.still, options.className)
    .onMount(FollowPointer({ count, canChoose }).pipe(Mount.map(onInput)))
    .children(
      h.div
        .class(plotClass.bars)
        .attrs({
          "data-dense": count > DENSE ? "true" : undefined,
          "data-many": count > MANY && count <= DENSE ? "true" : undefined,
        })
        .children(
          buckets.map((bucket, index) =>
            h.div
              .key(String(bucket.at))
              .class(plotClass.column)
              .attrs({
                "aria-hidden": "true",
                "data-active": index === state.active ? "true" : undefined,
                "data-out": index < start || index >= end ? "true" : undefined,
              })
              .children(
                bucket.missing
                  ? h.i.class(plotClass.noData).style(hatched)
                  : null,
                stack.map(([name, bar]) => {
                  const value = Number(bucket[name]);
                  return value > 0
                    ? h.i
                        .key(name)
                        .class(plotClass.bar, bar)
                        .style({ height: percent(value, top) })
                    : null;
                }),
              ),
          ),
        ),
      options.empty ? h.p.class(plotClass.empty).children(options.empty) : null,
      window && end > start
        ? h.div.class(plotClass.window).style({
            left: percent(start, count),
            width: percent(end - start, count),
          })
        : null,
      canChoose && count > 0 ? [thumb("start"), thumb("end")] : null,
    );
}
