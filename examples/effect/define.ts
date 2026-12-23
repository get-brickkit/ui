import { Effect, Exit, Scope } from "effect";
import type { Component } from "effect/ui";
import { BrowserHost, type Html } from "effect/ui/html";
import type { ExampleCode, Mounted } from "../define";

/**
 * The Effect version of an example. Its states are those of the React one, so
 * `View` takes the same props.
 */
export type EffectExample<Props> = {
  /** The component itself, for a test that draws it somewhere else. */
  View: ExampleView<string, Props, any, any>;
  /** Puts it in an element, until `unmount`. */
  mount: (element: Element, props: Props) => Mounted<Props>;
  code: ExampleCode;
};

type ExampleView<Name extends string, Props, Model, Msg> = Component.Component<
  Name,
  Props,
  Model,
  Msg,
  never,
  never,
  Html.Elements
>;

let mounts = 0;

export const defineEffectExample = <Name extends string, Props, Model, Msg>({
  View,
  code,
}: {
  View: ExampleView<Name, Props, Model, Msg>;
  code: ExampleCode;
}): EffectExample<Props> => ({
  View,
  code,
  mount(element, props) {
    const scope = Scope.makeUnsafe();
    const root = Effect.runSync(
      BrowserHost.mountEffect(View, Effect.succeed(props), element, {
        // The page has a head of its own, and more than one example.
        head: false,
        key: String(mounts++),
      }).pipe(Scope.provide(scope)),
    );
    return {
      redraw: (next) => root.setProps(next),
      unmount: () => void Effect.runFork(Scope.close(scope, Exit.void)),
    };
  },
});

/** The code of an item that needs nothing around it but a component. */
export const plainCode = (
  name: string,
  file: string,
  data: ExampleCode["data"] = {},
  /** Import lines that the data needs. */
  more: (props: string) => string = () => "",
): ExampleCode => ({
  imports: (props) => `import { Schema } from "effect";
import { Html } from "effect/ui/html";
import { ${name} } from "@/components/brick/${file}";
${more(props)}`,
  data,
  body: (props) => `export const Example = Html.component({
  name: "Example",
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => ${name}(h, { props: { ${props} } }),
});`,
});

/** The same, for an item that can be loaded again after an error. */
export function retryCode(...args: Parameters<typeof plainCode>): ExampleCode {
  const code = plainCode(...args);
  return {
    ...code,
    body: (props) =>
      code.body(
        /(^|, )error: /.test(props) ? `${props}, canRetry: true` : props,
      ),
  };
}
