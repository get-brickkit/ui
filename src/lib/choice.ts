import { useSyncExternalStore } from "react";

/**
 * A choice that holds for the whole site and for the next visit. The server
 * and the first client render use the first option, so the page hydrates
 * without a mismatch and the stored choice follows.
 */
function createChoice<T extends string>(
  key: string,
  options: readonly [T, ...T[]],
) {
  const listeners = new Set<() => void>();
  let current: T | null = null;
  const valid = (value: string | null) =>
    options.find((option) => option === value);

  const read = (): T => {
    if (current === null) {
      let stored: string | null = null;
      try {
        stored = localStorage.getItem(key);
      } catch {
        // Storage can be off. The choice then lasts for this visit.
      }
      current = valid(stored) ?? options[0];
    }
    return current;
  };
  return {
    options,
    set(value: T) {
      current = value;
      try {
        localStorage.setItem(key, value);
      } catch {
        // See above.
      }
      for (const listener of listeners) listener();
    },
    use: () =>
      useSyncExternalStore(
        (listener) => {
          listeners.add(listener);
          return () => listeners.delete(listener);
        },
        read,
        () => options[0],
      ),
  };
}

export const packageManager = createChoice("package-manager", [
  "npm",
  "pnpm",
  "yarn",
  "bun",
]);
export type PackageManager = (typeof packageManager.options)[number];

const SHADCN: Record<PackageManager, string> = {
  pnpm: "pnpm dlx shadcn@latest",
  npm: "npx shadcn@latest",
  yarn: "yarn dlx shadcn@latest",
  bun: "bunx shadcn@latest",
};
const ADD: Record<PackageManager, string> = {
  pnpm: "pnpm add",
  npm: "npm install",
  yarn: "yarn add",
  bun: "bun add",
};
export const commandLine = (
  manager: PackageManager,
  tool: "shadcn" | "add",
  args: string,
) => `${(tool === "shadcn" ? SHADCN : ADD)[manager]} ${args}`;
