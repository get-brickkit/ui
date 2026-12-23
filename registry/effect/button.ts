import "@ui-sdk/web/button";
import { Html } from "effect/ui/html";
import {
  buttonClass,
  type ButtonSize,
  type ButtonVariant,
} from "../core/styles";

const UiButton = Html.customElement({ tag: "ui-button" });

/** What you chain goes to the button: `Button(h).on("click", ...)("Save")`. */
export const Button = <M>(
  h: Html.H<M>,
  { variant, size }: { variant?: ButtonVariant; size?: ButtonSize } = {},
) =>
  h.button
    .attr("type", "button")
    .class(buttonClass(variant, size))
    .forward((button) => UiButton(h).children(button));
