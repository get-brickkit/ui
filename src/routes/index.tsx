import { createFileRoute, Link } from "@tanstack/react-router";
import { lazy, useRef, useState, type ReactNode } from "react";
import { Box } from "@/home/box";
import { Field } from "@/home/field";
import { Questions } from "@/home/questions";
import { Theme } from "@/home/theme";
import { useRunning } from "@/home/use-running";
import { Wall } from "@/home/wall";
import { seo } from "@/lib/seo";
import { site } from "@/lib/site";

const UptimeBox = lazy(() => import("@/home/boxes/uptime"));
const LogsBox = lazy(() => import("@/home/boxes/logs"));
const CodeBox = lazy(() => import("@/home/boxes/code"));
const NetworkBox = lazy(() => import("@/home/boxes/network"));
const FilesBox = lazy(() => import("@/home/boxes/files"));
const AgentBox = lazy(() => import("@/home/boxes/agent"));

export const Route = createFileRoute("/")({
  head: () =>
    seo({ title: site.title, description: site.description, path: "/" }),
  component: Home,
});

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
              <Field shape="hero" errorRate={errorRate} moving={playing} />
            </div>
          }
        />
      </div>

      <section className="section" aria-labelledby="components">
        <Opening id="components" title="The components">
          Each one comes in a React and an Effect version, which look and behave
          the same.
        </Opening>
        <div className="boxes">
          <Box name="uptime" items={{ "status-banner": "Status banner" }}>
            <UptimeBox />
          </Box>
          <Box
            name="logs"
            items={{ "log-volume": "Log volume", "log-stream": "Log stream" }}
          >
            <LogsBox />
          </Box>
          <Box name="code" items={{ "code-samples": "Code samples" }}>
            <CodeBox />
          </Box>
        </div>
      </section>

      <Theme />

      <section className="section" aria-labelledby="network">
        <div className="statement">
          <h2 id="network">It keeps working when the network does not</h2>
        </div>
        <Box name="network">
          <NetworkBox />
        </Box>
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
        <Box name="files">
          <FilesBox />
        </Box>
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
        <Box name="agent">
          <AgentBox />
        </Box>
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
    <div className="start">
      <Link to="/docs/$" params={{ _splat: "installation" }} className="go">
        Get started
      </Link>
      <Link to="/docs/$" params={{ _splat: "components" }} className="go plain">
        Browse components
      </Link>
    </div>
  );
}
