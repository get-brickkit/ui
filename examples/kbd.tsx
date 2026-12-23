import { SHORTCUTS } from "../registry/core/kbd";
import { Button } from "../registry/react/button";
import { Kbd, KbdGroup } from "../registry/react/kbd";
import { defineExample } from "./define";

type Props = {
  keys: string[];
  /** The keys are on a button with these words. */
  button?: string;
};

function View({ keys, button }: Props) {
  return (
    <div className="flex min-h-40 items-center justify-center">
      {button ? (
        <Button
          variant="primary"
          size="md"
          className="gap-3 pr-2"
          aria-keyshortcuts={SHORTCUTS.send.aria}
        >
          {button}
          <KbdGroup keys={keys} tone="inherit" silent />
        </Button>
      ) : keys.length === 1 ? (
        <Kbd name={keys[0]!} />
      ) : (
        <KbdGroup keys={keys} />
      )}
    </div>
  );
}

export default defineExample<Props>({
  states: [
    {
      id: "group",
      title: "Together",
      meaning: "Two keys that are pressed at the same time.",
      cause: "`KbdGroup` with two `keys`",
      props: { keys: ["mod", "k"] },
      shows: ["K"],
    },
    {
      id: "one",
      title: "One key",
      meaning: "A single key.",
      cause: "`Kbd` with a `name`",
      props: { keys: ["/"] },
      shows: ["/"],
    },
    {
      id: "button",
      title: "On a button",
      meaning:
        "The keys take the colours of the button, and only the button names the shortcut.",
      cause: "`tone` is `inherit` and `silent` is set",
      props: { keys: ["mod", "enter"], button: "Send" },
      shows: ["Send"],
    },
    {
      id: "many",
      title: "Three keys",
      meaning: "Any number of keys fits.",
      cause: "`KbdGroup` with three `keys`",
      props: { keys: ["mod", "shift", "up"] },
      shows: ["Shift"],
    },
  ],
  View,
  code: {
    imports: (props) =>
      props.includes("button=")
        ? `import { Button } from "@/components/brick/button";
import { KbdGroup } from "@/components/brick/kbd";`
        : `import { ${props.includes(",") ? "KbdGroup" : "Kbd"} } from "@/components/brick/kbd";`,
    data: {},
    body: (props) => {
      const [, button] = / button="(.*?)"/.exec(props) ?? [];
      if (button) {
        const keys = props.replace(` button="${button}"`, "");
        return `return (
  <Button variant="primary" size="md" className="gap-3 pr-2" aria-keyshortcuts="Meta+Enter Control+Enter">
    ${button}
    <KbdGroup ${keys} tone="inherit" silent />
  </Button>
);`;
      }
      return props.includes(",")
        ? `return <KbdGroup ${props} />;`
        : `return <Kbd ${props.replace(/keys=\{\[(.*)\]\}/, "name=$1")} />;`;
    },
  },
});
