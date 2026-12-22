import { createFileRoute, Link } from "@tanstack/react-router";
import { CopyCommand } from "@/components/copy-command";
import { Wall } from "@/home/wall";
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
      <section className="closing">
        <h2>
          <span>
            The <Item name="approval-card">approval card</Item> is ready to
            install.
          </span>{" "}
          So are the <Item name="run-timeline">run timeline</Item>,{" "}
          <Item name="tool-call">tool call</Item>,{" "}
          <Item name="eval-table">eval table</Item> and{" "}
          <Item name="mcp-inspector">MCP inspector</Item>. The other panels
          above are a demo.
        </h2>
      </section>
    </main>
  );
}

function Item({ name, children }: { name: string; children: string }) {
  return (
    <Link to="/docs/$" params={{ _splat: `components/${name}` }}>
      {children}
    </Link>
  );
}
