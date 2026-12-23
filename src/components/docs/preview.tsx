import { useState } from "react";
import { useExample } from "@/lib/examples";
import type { DocPage } from "@/lib/docs-types";
import { CodeBlock } from "./code";
import { DitherSwitch, SmoothHint } from "./dither-switch";
import { ItemView } from "./item-view";

/** An item in any of its states, with the code for the one that shows. */
export function Preview({ item, page }: { item: string; page: DocPage }) {
  const { states } = useExample(item);
  const [id, setId] = useState(states[0]!.id);
  const state = states.find((each) => each.id === id)!;
  return (
    <div className="preview" data-example={item}>
      <h2 className="sr-only">Preview</h2>
      <div className="preview-bar">
        <div role="group" aria-label="State" className="states">
          {states.map((each) => (
            <button
              key={each.id}
              type="button"
              className="tab"
              aria-pressed={each.id === id}
              onClick={() => setId(each.id)}
            >
              {each.title}
            </button>
          ))}
        </div>
        {page.dithered ? <DitherSwitch /> : null}
      </div>
      <div className="stage">
        <ItemView
          key={id}
          item={item}
          props={state.props}
          framework={page.framework}
        />
      </div>
      {page.dithered ? <SmoothHint /> : null}
      <CodeBlock
        key={`${page.framework} ${id}`}
        sample={page.samples[id]!}
        fold="peek"
      />
    </div>
  );
}
