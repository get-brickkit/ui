import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useFrameworkAddress } from "@/components/docs/framework-address";
import { frameworkSearch } from "@/lib/framework-search";

export const Route = createFileRoute("/kits")({
  ...frameworkSearch,
  component: Kits,
});

function Kits() {
  useFrameworkAddress();
  return <Outlet />;
}
