import { useState } from "react";
import { CopyCommand } from "@/components/copy-command";
import { CodeBlock } from "@/components/docs/code";
import added from "@/generated/added.json";
import card from "@/generated/added/brick/approval-card.tsx.json";
import { commandLine, packageManager } from "@/lib/choice";
import type { CodeSample } from "@/lib/docs-types";

const sources = import.meta.glob<CodeSample>("../generated/added/**/*.json", {
  import: "default",
});

type File = (typeof added)[number];
const nameOf = ({ path }: File) => path.slice(path.lastIndexOf("/") + 1);
const inCore = ({ path }: File) => path.startsWith("brick/core/");

/** What one command adds to a project, file by file, from the registry. */
export function Yours() {
  const manager = packageManager.use();
  const [sample, setSample] = useState<CodeSample>(card);
  const [failed, setFailed] = useState(false);
  const show = ({ path }: File) => {
    setFailed(false);
    sources[`../generated/added/${path}.json`]!().then(setSample, () =>
      setFailed(true),
    );
  };
  const files = (all: File[]) =>
    all.map((file) => (
      <li key={file.path}>
        <button
          type="button"
          aria-pressed={file.path === sample.title}
          onClick={() => show(file)}
        >
          {nameOf(file)}
          <span aria-label={`${file.lines} lines`}>{file.lines}</span>
        </button>
      </li>
    ));
  return (
    <section className="section yours" aria-labelledby="yours">
      <div className="words">
        <h2 id="yours">The code is yours</h2>
        <p>
          The command copies these {added.length} files into your project. There
          is no Brick UI package behind them, so you read and change them like
          the rest of your app.
        </p>
        <div className="install">
          <CopyCommand
            command={commandLine(manager, "shadcn", "add @brick/approval-card")}
          />
        </div>
      </div>
      <div className="files">
        <nav className="tree" aria-label="Files the command adds">
          <ul>
            <li>
              <span>components/brick/</span>
              <ul>
                {files(added.filter((file) => !inCore(file)))}
                <li>
                  <span>core/</span>
                  <ul>{files(added.filter(inCore))}</ul>
                </li>
              </ul>
            </li>
          </ul>
          {failed ? (
            <p role="alert" className="px-4 py-2 text-destructive">
              The file could not be loaded.
            </p>
          ) : null}
        </nav>
        <CodeBlock key={sample.title} sample={sample} />
      </div>
    </section>
  );
}
