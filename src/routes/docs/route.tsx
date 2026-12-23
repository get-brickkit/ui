import {
  createFileRoute,
  Outlet,
  retainSearchParams,
  stripSearchParams,
} from "@tanstack/react-router";
import { DocsShell } from "@/components/docs/shell";
import { framework } from "@/lib/choice";
import type { Framework } from "@/lib/docs-types";

type DocsSearch = { framework?: Framework | undefined };

export const Route = createFileRoute("/docs")({
  // The router writes the address, so the choice has to be in what it knows.
  validateSearch: (search): DocsSearch => ({
    framework: framework.options.find((each) => each === search.framework),
  }),
  search: {
    middlewares: [
      // A link to another page keeps the version, and React has no parameter.
      retainSearchParams<DocsSearch>(["framework"]),
      stripSearchParams<DocsSearch>({ framework: "react" }),
    ],
  },
  component: () => (
    <DocsShell>
      <Outlet />
    </DocsShell>
  ),
});
