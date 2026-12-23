import data from "../generated/nav.json";
import kitPages from "../generated/kits.json";
import type { DocLink, DocNav } from "./docs-types";

// Apart from docs.ts and examples.ts, because the header is on every page.
export const nav: DocNav = data;
/** The page of all kits, and then each one. */
export const kits: DocLink[] = kitPages;
