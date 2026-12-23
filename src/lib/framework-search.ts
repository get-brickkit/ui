import { retainSearchParams, stripSearchParams } from "@tanstack/react-router";
import { framework } from "./choice";
import type { Framework } from "./docs-types";

type FrameworkSearch = { framework?: Framework | undefined };

/** The version in the address, for every route whose pages have two of them. */
export const frameworkSearch = {
  // The router writes the address, so the choice has to be in what it knows.
  validateSearch: (search: Record<string, unknown>): FrameworkSearch => ({
    framework: framework.options.find((each) => each === search.framework),
  }),
  search: {
    middlewares: [
      // A link to another page keeps the version, and React has no parameter.
      retainSearchParams<FrameworkSearch>(["framework"]),
      stripSearchParams<FrameworkSearch>({ framework: "react" }),
    ],
  },
};
