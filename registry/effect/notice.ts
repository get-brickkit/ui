import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";
import { revealHidden } from "../core/format";
import { noticeClass } from "../core/styles";

/** Says that there is nothing here, or that something failed. */
export const Notice = <M, A extends View.Children<M> = []>(
  h: Html.H<M>,
  options: {
    readonly title: string;
    readonly text?: string;
    readonly action?: A;
    readonly alert?: boolean;
  },
) =>
  h.div
    .class(noticeClass.root)
    .attr("role", options.alert ? "alert" : undefined)
    .children(
      h.p.class(noticeClass.title).children(revealHidden(options.title)),
      options.text
        ? h.p.class(noticeClass.text).children(revealHidden(options.text))
        : null,
      options.action,
    );
