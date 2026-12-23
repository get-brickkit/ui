import { Schema } from "effect";
import { Html } from "effect/ui/html";
import { SHORTCUTS } from "../../registry/core/kbd";
import { Button } from "../../registry/effect/button";
import { Kbd, KbdGroup } from "../../registry/effect/kbd";
import { defineEffectExample } from "./define";

const View = Html.component({
  name: "Example",
  props: Schema.Struct({
    keys: Schema.Array(Schema.String),
    button: Schema.optional(Schema.String),
  }),
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => {
    const { keys, button } = h.props;
    return h.div.class("flex min-h-40 items-center justify-center").children(
      button
        ? Button(h, { variant: "primary", size: "md" })
            .class("gap-3 pr-2")
            .attr("aria-keyshortcuts", SHORTCUTS.send.aria)
            .children(
              button,
              KbdGroup(h, { props: { keys, tone: "inherit", silent: true } }),
            )
        : keys.length === 1
          ? Kbd(h, { props: { name: keys[0]! } })
          : KbdGroup(h, { props: { keys } }),
    );
  },
});

const isOne = (props: string) => !props.includes(",");

export default defineEffectExample({
  View,
  code: {
    imports: (props) => `import { Schema } from "effect";
import { Html } from "effect/ui/html";
${props.includes("button:") ? 'import { Button } from "@/components/brick/button";\n' : ""}import { ${isOne(props) ? "Kbd" : "KbdGroup"} } from "@/components/brick/kbd";`,
    data: {},
    body: (props) => {
      const [text = "", button] = /, button: "(.*?)"/.exec(props) ?? [];
      const keys = props.replace(text, "");
      const view = button
        ? `Button(h, { variant: "primary", size: "md" })
    .class("gap-3 pr-2")
    .attr("aria-keyshortcuts", "Meta+Enter Control+Enter")
    .children("${button}", KbdGroup(h, { props: { ${keys}, tone: "inherit", silent: true } }))`
        : isOne(props)
          ? `Kbd(h, { props: { ${props.replace(/keys: \[(.*)\]/, "name: $1")} } })`
          : `KbdGroup(h, { props: { ${props} } })`;
      return `export const Example = Html.component({
  name: "Example",
  model: Schema.Null,
  message: Schema.Never,
}).make({
  init: () => null,
  update: ($) => $.model,
  view: (h) => ${view},
});`;
    },
  },
});
