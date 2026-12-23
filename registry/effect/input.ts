import "@ui-sdk/web/input";
import { Html } from "effect/ui/html";
import { inputClass } from "../core/styles";

const UiInput = Html.customElement({ tag: "ui-input" });

/** What you chain goes to the input: `Input(h).value(text).on("input", ...)`. */
export const Input = <M>(h: Html.H<M>) =>
  h.input.class(inputClass).forward((input) => UiInput(h).children(input));
