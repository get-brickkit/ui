import { createFileRoute, Link } from "@tanstack/react-router";
import { CopyCommand } from "@/components/copy-command";
import { near } from "@/home/near";
import { Questions } from "@/home/questions";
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
const Yours = near(
  () => import("@/home/yours").then((module) => module.Yours),
  "44rem",
);
const Agent = near(
  () => import("@/home/agent").then((module) => module.Agent),
  "52rem",
);
const SECTIONS = [Components, Theme, Network, Yours, Agent];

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
  return (
    <main id="content" className="flex-1">
      <Wall>
        <h1>React components for the screens you open at 3am</h1>
        <p>
          Approvals, run timelines, tool calls, evals and MCP. Open source,
          installed with the shadcn CLI, and the code is yours to change.
        </p>
        <Start />
      </Wall>
      <Components />
      <Theme />
      <Network />
      <Yours />
      <Agent />
      <Questions />
      <section className="statement closing" aria-labelledby="closing">
        <h2 id="closing">One command, and the approval card is in your app</h2>
        <Start />
      </section>
    </main>
  );
}

/** The two ways in: look around, or take the first component. */
function Start() {
  const manager = packageManager.use();
  return (
    <div className="start">
      <Link to="/docs/$" params={{ _splat: "components" }} className="go">
        Browse components
      </Link>
      <CopyCommand
        command={commandLine(manager, "shadcn", "add @brick/approval-card")}
      />
    </div>
  );
}
