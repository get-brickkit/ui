import type { Html } from "effect/ui/html";
import type { IconNode } from "lucide";

export type { IconNode } from "lucide";

/** An icon of `lucide`, sized by what is around it. The words are beside it. */
export const Icon = <M>(h: Html.H<M>, node: IconNode) =>
  h.svg
    .attrs({
      width: "24",
      height: "24",
      viewBox: "0 0 24 24",
      fill: "none",
      stroke: "currentColor",
      "stroke-width": "2",
      "stroke-linecap": "round",
      "stroke-linejoin": "round",
      "aria-hidden": "true",
    })
    .children(
      node.map(([tag, attributes]) =>
        // The names come from the data of the icon, so the types cannot know them.
        (h as unknown as Record<string, Html.H<M>["path"]>)[tag]!.attrs(
          Object.fromEntries(
            Object.entries(attributes).map(([name, value]) => [
              name,
              String(value),
            ]),
          ),
        ),
      ),
    );
