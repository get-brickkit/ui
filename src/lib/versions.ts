import { useState } from "react";
import { framework } from "./choice";
import type { DocPage, Framework } from "./docs-types";

/**
 * What the page draws. The server does not know the choice, so its HTML has
 * both versions and CSS hides one. After that there is one, which keeps its
 * place and its state when the choice changes.
 */
export function useVersions(
  pages: Record<Framework, DocPage>,
): Array<{ slot: Framework; page: DocPage }> {
  const chosen = framework.useKnown();
  const [slot, setSlot] = useState(chosen);
  if (chosen && !slot) setSlot(chosen);
  if (!pages.react.versions) return [{ slot: "react", page: pages.react }];
  return chosen
    ? [{ slot: slot ?? chosen, page: pages[chosen] }]
    : framework.options.map((each) => ({ slot: each, page: pages[each] }));
}
