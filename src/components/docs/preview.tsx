import { useState } from "react";
import { exampleOf } from "@/lib/examples";
import type { DocPage } from "@/lib/docs-types";
import { CodeBlock } from "./code";

/** An item in any of its states, with the code for the one that shows. */
export function Preview({ item, page }: { item: string; page: DocPage }) {
  const { states, View } = exampleOf(item);
  const [id, setId] = useState(states[0]!.id);
  const state = states.find((each) => each.id === id)!;
  return (
    <div className="preview">
      <h2 className="sr-only">Preview</h2>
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
      <div className="stage">
        <View key={id} {...state.props} />
      </div>
      <CodeBlock key={id} sample={page.samples[id]!} fold="peek" />
    </div>
  );
}
