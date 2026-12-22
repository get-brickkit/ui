"use client";

import { Input as UiInput } from "@ui-sdk/react/input";
import { Textarea as UiTextarea } from "@ui-sdk/react/textarea";
import type { ComponentProps } from "react";
import { cx, inputClass, textareaClass } from "../core/styles";

export type InputProps = Omit<ComponentProps<typeof UiInput>, "className"> & {
  className?: string;
};

export function Input({ className, ...props }: InputProps) {
  return <UiInput className={cx(inputClass, className)} {...props} />;
}

export type TextareaProps = Omit<
  ComponentProps<typeof UiTextarea>,
  "className"
> & { className?: string };

export function Textarea({ className, ...props }: TextareaProps) {
  return <UiTextarea className={cx(textareaClass, className)} {...props} />;
}
