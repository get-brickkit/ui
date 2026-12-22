import data from "../generated/nav.json";
import type { DocNav } from "./docs-types";

// Apart from docs.ts and examples.ts, because the header is on every page.
export const nav: DocNav = data;
