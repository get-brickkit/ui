import { createFileRoute } from "@tanstack/react-router";
import { CopyCommand } from "@/components/copy-command";
import { LiveDemo } from "@/components/live-demo";
import { seo } from "@/lib/seo";
import { site } from "@/lib/site";

export const Route = createFileRoute("/")({
  head: () =>
    seo({ title: site.title, description: site.description, path: "/" }),
  component: Home,
});

function Home() {
  return (
    <main id="content" className="frame flex-1 pb-24">
      <section className="grid items-end gap-x-12 gap-y-6 pt-10 pb-7 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <div>
          <h1 className="max-w-xl text-3xl leading-tight font-semibold tracking-tight text-balance sm:text-4xl">
            Agent screens that survive a dropped connection
          </h1>
          <p className="mt-4 max-w-xl text-muted-foreground">
            Approvals, run timelines, tool calls, eval tables and an MCP
            inspector for your shadcn project. They end up in the right state
            after a retry, a lost event or a refresh in the middle of a tool
            call.
          </p>
        </div>
        <CopyCommand command="bunx shadcn@latest add @brick/agent-run-screen" />
      </section>
      <LiveDemo />
    </main>
  );
}
