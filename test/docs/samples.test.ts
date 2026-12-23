// @vitest-environment node
import { expect, it } from "vitest";
import type { ItemState } from "../../examples/define";
import { CATALOG } from "../../scripts/catalog";
import { exampleOf, hasExample, samplesOf } from "../../scripts/docs/samples";

/** What the code has to pass, for a button of the preview to be there. */
const NEEDS: Record<string, RegExp> = {
  "request-log: Try again": /onRetry=|canRetry: true/,
  "request-log: Clear filters": /onClearFilters=|canClearFilters: true/,
  "mcp-inspector: Sign in: Sentry": /onAuthorize=/,
  "mcp-inspector: Try again: Warehouse": /onConnect=/,
  "agent-run-screen: Connect now": /onReconnect=/,
  "agent-run-screen: Approve": /onDecide=/,
};

const cases = CATALOG.filter(hasExample).flatMap(({ name, react, effect }) => [
  ...(react ? ([[name, "react"]] as const) : []),
  ...(effect ? ([[name, "effect"]] as const) : []),
]);

it.each(cases)(
  "the code of %s (%s) has the buttons of its preview",
  async (item, framework) => {
    const samples = await samplesOf(item, framework);
    const { states } = await exampleOf(item);
    for (const state of states as Array<ItemState<unknown>>) {
      const code = samples.get(state.id)!;
      for (const button of state.buttons ?? []) {
        const need = NEEDS[`${item}: ${button}`];
        if (need) expect(code, `${state.id}: ${button}`).toMatch(need);
      }
    }
  },
);
