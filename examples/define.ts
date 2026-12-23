import type { ReactNode } from "react";

/** One state of an item: its props, and what has to be on screen for them. */
export type ItemState<Props> = {
  id: string;
  title: string;
  /** What the state means, for the States table. */
  meaning: string;
  /** Which event or answer leads to it. */
  cause: string;
  props: Props;
  /** Text that has to be on screen. */
  shows: string[];
  /** Text that must not be. */
  hides?: string[];
  /** Names of buttons that are there, and can be pressed. */
  buttons?: string[];
  /** Names of buttons that are there, and cannot. */
  busy?: string[];
};

/**
 * Everything the site and the tests need to know about one item. The preview,
 * the code under it, the States table, the gallery card and the browser check
 * are all made from it. The first state is the one people see first.
 */
export type Example<Props> = {
  states: Array<ItemState<Props>>;
  /** Draws the item with the props of a state. */
  View: (props: Props) => ReactNode;
  code: ExampleCode;
};

/** The code under a preview, made from the props of the state. */
export type ExampleCode = {
  /** Import lines of the sample, for a project that has installed the item. They can depend on the props. */
  imports: string | ((props: string) => string);
  /**
   * Props that are data, by name: the type and the file it comes from. When
   * people make it with a function, `make` is that call.
   */
  data: Record<
    string,
    readonly [type: string, from: string] | { make: (value: never) => string }
  >;
  /**
   * What comes after the data. In React, the component's body, given the props
   * as JSX attributes. In Effect, the component, given them as the fields of
   * an object.
   */
  body: (props: string) => string;
};

/** An example of the Effect version that is in the page. */
export type Mounted<Props> = {
  redraw: (props: Props) => void;
  unmount: () => void;
};

export const defineExample = <Props>(example: Example<Props>) => example;
