import { useSyncExternalStore } from "react";

/**
 * A choice that holds for the whole site and for the next visit. It is on the
 * html element, as `data-<key>`, for CSS that cannot wait for React. The script
 * in the head puts it there. The server and the first client render do not know
 * it, so the page hydrates without a mismatch and the choice follows.
 */
function createChoice<T extends string>(
  key: string,
  options: readonly [T, ...T[]],
) {
  const attribute = `data-${key}`;
  const listeners = new Set<() => void>();
  const read = (): T => {
    const given = document.documentElement.getAttribute(attribute);
    return options.find((option) => option === given) ?? options[0];
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  return {
    key,
    options,
    get: read,
    set(value: T) {
      document.documentElement.setAttribute(attribute, value);
      try {
        localStorage.setItem(key, value);
      } catch {
        // Storage can be off. The choice then lasts for this visit.
      }
      for (const listener of listeners) listener();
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

/** Textures, or gradients and flat colours, in the charts, as `data-dither="off"` has it. */
export const dither = createChoice("dither", ["on", "off"]);

/** Which version of the components the docs show. It is in the address too. */
export const framework = createChoice("framework", ["react", "effect"]);

/**
 * Puts the choices on the html element, so the first paint is right. The one
 * in the address wins over the stored one.
 */
export const choiceScript = `{const q=new URLSearchParams(location.search);
for(const [k,all] of ${JSON.stringify([framework, packageManager, dither].map(({ key, options }) => [key, options]))}){
let v=k==="framework"?q.get(k):null;
try{if(!all.includes(v))v=localStorage.getItem(k)}catch{}
if(all.includes(v))document.documentElement.setAttribute("data-"+k,v)}}`;
/** Marks a Mac, whose shortcuts have another key. */
export const macScript = `if(/^(Mac|iP)/.test(navigator.platform))document.documentElement.dataset.mac=""`;
/**
 * Goes to the heading in the address, at the end of the body. The browser finds
 * the one of the first version, which is hidden when the choice is another. It
 * goes there again when the font is here, unless somebody has moved on.
 */
export const headingScript = `if(location.hash){let still=true;
const f=document.documentElement.dataset.framework||"react",id=location.hash.slice(1);
for(const e of ["wheel","touchmove","keydown","pointerdown"])addEventListener(e,()=>{still=false},{once:true,passive:true});
const go=()=>{if(still)(document.querySelector("[data-version="+f+"] #"+CSS.escape(id))||document.getElementById(id))?.scrollIntoView()};
go();document.fonts.ready.then(go)}`;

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
