import { createFileRoute, Link } from "@tanstack/react-router";
import { CopyCommand } from "@/components/copy-command";
import { LiveDemo } from "@/components/live-demo";
import { commandLine, packageManager } from "@/lib/choice";
import { seo } from "@/lib/seo";
import { site } from "@/lib/site";

export const Route = createFileRoute("/")({
  head: () =>
    seo({ title: site.title, description: site.description, path: "/" }),
  component: Home,
});

function Home() {
  const manager = packageManager.use();
  return (
    <main id="content" className="frame flex-1 pb-24">
      <section className="grid items-end gap-x-12 gap-y-6 pt-10 pb-7 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div>
          <h1 className="max-w-xl text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
            Internal tools that survive a dropped connection
          </h1>
          <p className="mt-4 max-w-xl text-muted-foreground">
            React screens for teams that build internal tools, as source you add
            with the shadcn CLI. The first ones run AI agents: approvals,
            timelines, tool calls, evals and MCP. A retry, a lost event or a
            refresh in the middle of a call leaves them in the right state.
          </p>
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <CopyCommand
            command={commandLine(
              manager,
              "shadcn",
              "add @brick/agent-run-screen",
            )}
          />
          <p className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
            <Link
              to="/docs/$"
              params={{ _splat: "installation" }}
              className="link"
            >
              Install it
            </Link>
            <Link
              to="/docs/$"
              params={{ _splat: "components" }}
              className="link"
            >
              See every component
            </Link>
          </p>
        </div>
      </section>
      <LiveDemo />
    </main>
  );
}
