import type { DocPage, Framework } from "./docs-types";

const pages = import.meta.glob<DocPage>("../generated/pages/**/*.json", {
  import: "default",
});

/** A page in each version, so a change between them has nothing to wait for. */
export async function loadPage(
  path: string,
): Promise<Record<Framework, DocPage> | null> {
  const [react, effect] = ["react", "effect"].map(
    (framework) => pages[`../generated/pages/${framework}${path}.json`],
  );
  if (!react || !effect) return null;
  const [one, other] = await Promise.all([react(), effect()]);
  return { react: one, effect: other };
}
