import { Schema } from "effect";
import type * as Window from "../core/window";

const TimeWindow = Schema.Struct({ from: Schema.Number, to: Schema.Number });
export const ChosenWindow: Schema.Codec<Window.ChosenWindow> = Schema.Struct({
  ...TimeWindow.fields,
  within: Schema.optionalKey(TimeWindow),
});

const Edge = Schema.Literals(["start", "end"]);
const PlotGesture: Schema.Codec<Window.PlotGesture> = Schema.Struct({
  type: Schema.Literals(["down", "move", "up", "cancel", "leave"]),
  at: Schema.Number,
  mouse: Schema.Boolean,
  edge: Schema.NullOr(Edge),
});
export const PlotInput: Schema.Codec<Window.PlotInput> = Schema.Union([
  PlotGesture,
  Schema.Struct({
    type: Schema.Literal("key"),
    edge: Edge,
    key: Schema.String,
  }),
  Schema.Struct({ type: Schema.Literal("focus"), edge: Edge }),
  Schema.Struct({ type: Schema.Literal("blur") }),
]);

export const plotFields = <Bucket>(bucket: Schema.Codec<Bucket>) => ({
  active: Schema.NullOr(Schema.Number),
  pressed: Schema.NullOr(Schema.Array(bucket)),
  drag: Schema.NullOr(
    Schema.Struct({
      from: Schema.Number,
      grabbed: Schema.Boolean,
      moved: Schema.Boolean,
      before: Schema.NullOr(ChosenWindow),
    }),
  ),
});
