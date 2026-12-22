import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type { Page } from "playwright";

const source = readFileSync(
  createRequire(import.meta.url).resolve("axe-core/axe.min.js"),
  "utf8",
);

/** Runs axe on the page and gives one line per problem. */
export async function runAxe(page: Page): Promise<string[]> {
  await page.evaluate(source);
  return page.evaluate(async () => {
    const { axe } = window as unknown as { axe: typeof import("axe-core") };
    const { violations } = await axe.run(document, {
      // `region` wants landmarks, which are the page's business.
      rules: { region: { enabled: false } },
      resultTypes: ["violations"],
    });
    return violations.flatMap((violation) =>
      violation.nodes
        .slice(0, 3)
        .map(
          (node) =>
            `${violation.id} at ${node.target.join(" ")}: ${node.failureSummary?.split("\n")[1]?.trim()}`,
        ),
    );
  });
}
