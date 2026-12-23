import { useLayoutEffect, useRef, useState, type ComponentType } from "react";
import type { Mounted } from "../../../examples/define";
import type { EffectExample } from "../../../examples/effect/define";
import { framework as choice } from "@/lib/choice";
import type { Framework } from "@/lib/docs-types";
import { exampleOf, loadedEffect, loadEffect } from "@/lib/examples";
import { Notice } from "~registry/react/notice";

/**
 * An item with some props, in the version that is asked for. Until Effect is
 * here its place is empty. The React version, which looks the same, stands
 * there without being seen and gives it the right size.
 */
export function ItemView({
  item,
  props,
  framework,
  view: View = exampleOf(item).View,
}: {
  item: string;
  props: object;
  framework: Framework;
  /** The React version, when it is not among the examples of the docs. */
  view?: ComponentType<object>;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"waits" | "here" | "failed">("waits");
  useLayoutEffect(() => {
    // The server's HTML has both versions, and one of them is not the choice.
    if (framework === "react" || choice.get() !== framework) return;
    let mounted: Mounted<object> | undefined;
    let current = true;
    const mount = (example: EffectExample<object>) => {
      if (!current) return;
      mounted = example.mount(box.current!, props);
      setState("here");
    };
    const ready = loadedEffect(item);
    if (ready) mount(ready);
    else {
      loadEffect(item).then(mount, () => current && setState("failed"));
    }
    return () => {
      current = false;
      mounted?.unmount();
      setState("waits");
    };
  }, [item, props, framework]);
  if (framework === "react") return <View {...props} />;
  if (state === "failed") {
    return (
      <Notice
        alert
        title="Could not load the Effect version"
        text="Reload the page to try again."
      />
    );
  }
  return (
    <>
      {state === "waits" ? (
        <div className="invisible" aria-hidden="true" inert>
          <View {...props} />
        </div>
      ) : null}
      <div
        ref={box}
        data-effect={state}
        className={state === "here" ? "contents" : "hidden"}
      />
    </>
  );
}
