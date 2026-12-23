import { useSyncExternalStore } from "react";

/**
 * A choice that holds for the whole site and for the next visit. The server
 * and the first client render use the first option, so the page hydrates
 * without a mismatch and the stored choice follows. One that is `shared` is
 * also in the address, as `?key=value`, and an address that has it wins. It is
 * on the html element too, as `data-key`, for CSS that cannot wait for React.
 */
function createChoice<T extends string>(
  key: string,
  options: readonly [T, ...T[]],
  { shared = false } = {},
) {
  const listeners = new Set<() => void>();
  let current: T | null = null;
  const valid = (value: string | null) =>
    options.find((option) => option === value);

  const inAddress = () =>
    shared ? valid(new URLSearchParams(location.search).get(key)) : undefined;
  const store = (value: T) => {
    current = value;
    if (shared) document.documentElement.dataset[key] = value;
    try {
      localStorage.setItem(key, value);
    } catch {
      // See below.
    }
    for (const listener of listeners) listener();
  };
  const writeAddress = () => {
    const url = new URL(location.href);
    if (read() === options[0]) url.searchParams.delete(key);
    else url.searchParams.set(key, read());
    if (url.href !== location.href) {
      history.replaceState(history.state, "", url);
    }
  };

  const read = (): T => {
    if (current === null) {
      const given = inAddress();
      if (given) store(given);
    }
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
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return {
    options,
    get: read,
    set(value: T) {
      store(value);
      if (shared) writeAddress();
    },
    /** For a new address: takes the choice it has, or gives it the one there is. */
    follow() {
      const given = inAddress();
      // Also when nothing changed, in case the script in the head did not run.
      store(given ?? read());
      writeAddress();
    },
    use: () => useSyncExternalStore(subscribe, read, () => options[0]),
    /** The same, but null while the page is the one that the server made. */
    useKnown: () => useSyncExternalStore<T | null>(subscribe, read, () => null),
  };
}

export const packageManager = createChoice("package-manager", [
  "npm",
  "pnpm",
  "yarn",
  "bun",
]);
export type PackageManager = (typeof packageManager.options)[number];

/** Which version of the components the docs show. */
export const framework = createChoice("framework", ["react", "effect"], {
  shared: true,
});

/** Says which version it is in the head, so the first paint is right. */
export const frameworkScript = `{const a=${JSON.stringify(framework.options)};
let v=new URLSearchParams(location.search).get("framework");
try{if(!a.includes(v))v=localStorage.getItem("framework")}catch{}
if(a.includes(v))document.documentElement.dataset.framework=v}`;
/**
 * Goes to the heading in the address, at the end of the body. The browser finds
 * the one of the first version, which is hidden when the choice is another. It
 * goes there again when the font is here, unless somebody has moved on.
 */
export const headingScript = `{const f=document.documentElement.dataset.framework;
if(f&&location.hash){let still=true;
for(const e of ["wheel","touchmove","keydown","pointerdown"])addEventListener(e,()=>{still=false},{once:true,passive:true});
const go=()=>{if(still)document.querySelector("[data-version="+f+"] #"+CSS.escape(location.hash.slice(1)))?.scrollIntoView()};
go();document.fonts.ready.then(go)}}`;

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
