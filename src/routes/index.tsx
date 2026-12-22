import { createFileRoute, Link } from "@tanstack/react-router";
import { CopyCommand } from "@/components/copy-command";
import { near } from "@/home/near";
import { Wall } from "@/home/wall";
import { commandLine, packageManager } from "@/lib/choice";
import { seo } from "@/lib/seo";
import { site } from "@/lib/site";

const Components = near(
  () => import("@/home/components").then((module) => module.Components),
  "120rem",
);
const Theme = near(
  () => import("@/home/theme").then((module) => module.Theme),
  "56rem",
);
const Network = near(
  () => import("@/home/network").then((module) => module.Network),
  "60rem",
);
const SECTIONS = [Components, Theme, Network];

export const Route = createFileRoute("/")({
  loader: async () => {
    if (import.meta.env.SSR) {
      await Promise.all(SECTIONS.map((section) => section.preload()));
    }
  },
  head: () =>
    seo({ title: site.title, description: site.description, path: "/" }),
  component: Home,
});

function Home() {
  const manager = packageManager.use();
  return (
    <main id="content" className="flex-1">
      <Wall>
        <h1>React components for the screens you open at 3am</h1>
        <p>
          Approvals, run timelines, tool calls, evals and MCP. Open source,
          installed with the shadcn CLI, and the code is yours to change.
        </p>
        <div>
          <Link to="/docs/$" params={{ _splat: "components" }} className="go">
            Browse components
          </Link>
          <CopyCommand
            command={commandLine(manager, "shadcn", "add @brick/approval-card")}
          />
        </div>
      </Wall>
      <Components />
      <Theme />
      <Network />
      <section className="closing">
        <h2>
          <span>Start with the approval card.</span> One command puts it in your
          project.
        </h2>
      </section>
    </main>
  );
}
