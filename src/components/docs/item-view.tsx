import { useLayoutEffect, useRef, useState } from "react";
import type { Mounted } from "../../../examples/define";
import type { EffectExample } from "../../../examples/effect/define";
import type { Framework } from "@/lib/docs-types";
import { exampleOf, loadedEffect, loadEffect } from "@/lib/examples";
import { Notice } from "~registry/react/notice";

/**
 * An item with some props, in the version that is asked for. The React one
 * stands in until Effect is here. They look the same, so nothing jumps.
 */
export function ItemView({
  item,
  props,
  framework,
}: {
  item: string;
  props: object;
  framework: Framework;
}) {
  const { View } = exampleOf(item);
  const box = useRef<HTMLDivElement>(null);
  const [shows, setShows] = useState<"react" | "effect" | "failed">("react");
  useLayoutEffect(() => {
    if (framework === "react") return;
    let mounted: Mounted<object> | undefined;
    let current = true;
    const mount = (example: EffectExample<object>) => {
      if (!current) return;
      mounted = example.mount(box.current!, props);
      setShows("effect");
    };
    const ready = loadedEffect(item);
    if (ready) mount(ready);
    else {
      loadEffect(item).then(mount, () => current && setShows("failed"));
    }
    return () => {
      current = false;
      mounted?.unmount();
      setShows("react");
    };
  }, [item, props, framework]);
  if (shows === "failed") {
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
      {shows === "react" ? <View {...props} /> : null}
      <div
        ref={box}
        data-framework={shows}
        className={shows === "effect" ? "contents" : "hidden"}
      />
    </>
  );
}
