"use client";

import {
  Button as UiButton,
  type ButtonProps as UiButtonProps,
} from "@ui-sdk/react/button";
import {
  buttonClass,
  cx,
  type ButtonSize,
  type ButtonVariant,
} from "../core/styles";

export type ButtonProps = Omit<UiButtonProps, "className"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
};

export function Button({ variant, size, className, ...props }: ButtonProps) {
  return (
    <UiButton
      className={cx(buttonClass(variant, size), className)}
      {...props}
    />
  );
}
