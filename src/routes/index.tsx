import { createFileRoute, Link } from "@tanstack/react-router";
import { useRef, useState, type ReactNode } from "react";
import { Box } from "@/home/box";
import { Field } from "@/home/field";
import { Questions } from "@/home/questions";
import { useRunning } from "@/home/use-running";
import { Wall } from "@/home/wall";
import { seo } from "@/lib/seo";
import { site } from "@/lib/site";
import { CopyButton } from "~registry/react/text-block";

export const Route = createFileRoute("/")({
  head: () =>
    seo({ title: site.title, description: site.description, path: "/" }),
  component: Home,
});

/** The whole address, so it works before the registry is set up. */
const INSTALL = `npx shadcn@latest add ${site.url}/r/request-log.json`;

function Home() {
  const wall = useRef<HTMLDivElement>(null);
  const { running, playing, setPlaying } = useRunning(wall);
  const [errorRate, setErrorRate] = useState(0.14);
  return (
    <main id="content" className="flex-1">
      <div ref={wall}>
        <Wall
          running={running}
          playing={playing}
          onPlayingChange={setPlaying}
          onErrorRate={setErrorRate}
          hero={
            <div className="hero">
              <h1>React components for the screens you open at 3am</h1>
              <p>
                For observability, devops and internal tools. Open source,
                installed with the shadcn CLI, and the code is yours to change.
              </p>
              <Start />
              <div className="command">
                <code>{INSTALL}</code>
                <CopyButton text={INSTALL} label="Copy the command" />
              </div>
              <Field shape="hero" errorRate={errorRate} moving={playing} />
            </div>
          }
        />
      </div>

      <section className="section" aria-labelledby="components">
        <Opening id="components" title="The components" />
        <div className="boxes">
          <Box number={10} />
          <Box number={11} />
          <Box number={12} />
        </div>
      </section>

      <section className="section split" aria-labelledby="theme">
        <div className="words">
          <h2 id="theme">It already looks like your app</h2>
          <p>
            A component brings no theme. It reads the shadcn variables in your
            stylesheet, so change those and it follows.
          </p>
        </div>
        <Box number={13} />
      </section>

      <section className="section" aria-labelledby="network">
        <div className="statement">
          <h2 id="network">It keeps working when the network does not</h2>
        </div>
        <Box number={14} />
      </section>

      <section className="section split" aria-labelledby="yours">
        <div className="words">
          <h2 id="yours">The code is yours</h2>
          <p>
            The command copies the files into your project. There is no Brick UI
            package behind them, so you read and change them like the rest of
            your app.
          </p>
        </div>
        <Box number={15} />
      </section>

      <section className="section" aria-labelledby="agent">
        <Opening id="agent" title="Or have your agent add it">
          The shadcn MCP server reads this registry, so a coding agent can
          search it and install from it. The{" "}
          <Link to="/docs/$" params={{ _splat: "mcp" }} className="link">
            guide
          </Link>{" "}
          has the setup.
        </Opening>
        <Box number={16} />
      </section>

      <Questions />
      <section className="closing" aria-labelledby="closing">
        <h2 id="closing">Copy it, change it, ship it</h2>
        <div className="shore">
          <Field shape="closing" errorRate={errorRate} moving={playing} />
          <Start />
        </div>
      </section>
    </main>
  );
}

function Opening({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="opening">
      <h2 id={id}>{title}</h2>
      {children ? <p>{children}</p> : null}
    </div>
  );
}

function Start() {
  return (
    <Link to="/docs/$" params={{ _splat: "installation" }} className="go">
      Read the docs
    </Link>
  );
}
