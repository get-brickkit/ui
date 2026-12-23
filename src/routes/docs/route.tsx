import { createFileRoute, Outlet } from "@tanstack/react-router";
import { DocsShell } from "@/components/docs/shell";
import { frameworkSearch } from "@/lib/framework-search";

export const Route = createFileRoute("/docs")({
  ...frameworkSearch,
  component: () => (
    <DocsShell>
      <Outlet />
    </DocsShell>
  ),
});
