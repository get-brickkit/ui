import { useEffect, useState } from "react";
import type { CodeSample, DocPage, Framework } from "@/lib/docs-types";
import { Button } from "~registry/react/button";
import { Segmented } from "~registry/react/choice";
import { CodeBlock, Command } from "./code";

/** How to get an item: with the CLI, or by copying its files. */
export function Install({ item, page }: { item: string; page: DocPage }) {
  const [way, setWay] = useState<"command" | "manual">("command");
  const { npm, registries, colours, files } = page.manual!;
  return (
    <div className="flex flex-col gap-4">
      <div>
        <Segmented
          label="How to install"
          value={way}
          onValueChange={setWay}
          options={[
            ["command", "Command"],
            ["manual", "Manual"],
          ]}
        />
      </div>
      {way === "command" ? (
        <>
          <Command tool="shadcn" args={`add ${page.namespace}/${item}`} />
          <p className="prose">
            The registry has to be in your <code>components.json</code>.{" "}
            <a href="/docs/installation#add-the-registry">Add it first</a>.
          </p>
        </>
      ) : (
        <ol className="manual">
          <li>
            <p>Install the packages.</p>
            <Command tool="add" args={npm.join(" ")} />
          </li>
          {registries.map((address) => (
            <li key={address}>
              <p>
                Add <a href="https://dithercn.dev">dithercn</a>, which draws the
                texture.
              </p>
              <Command tool="shadcn" args={`add ${address}`} />
            </li>
          ))}
          <li>
            <p>Add these colours to your CSS file.</p>
            <CodeBlock sample={colours} />
          </li>
          <li>
            <p>Copy this file into your project.</p>
            <Files
              key={page.framework}
              files={files}
              framework={page.framework}
            />
          </li>
        </ol>
      )}
    </div>
  );
}

function Files({
  files,
  framework,
}: {
  files: string[];
  framework: Framework;
}) {
  const [source, setSource] = useState<Record<string, CodeSample> | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let current = true;
    setFailed(false);
    fetch(`/source-${framework}.json`)
      .then((response) => {
        if (!response.ok) throw new Error(String(response.status));
        return response.json() as Promise<Record<string, CodeSample>>;
      })
      .then(
        (all) => current && setSource(all),
        () => current && setFailed(true),
      );
    return () => {
      current = false;
    };
  }, [tries, framework]);

  if (failed) {
    return (
      <p className="prose" role="alert">
        The files could not be loaded.{" "}
        <Button onClick={() => setTries(tries + 1)}>Try again</Button>
      </p>
    );
  }
  if (!source) {
    return (
      <p className="code-block loading" role="status">
        Loading the files
      </p>
    );
  }
  const [main, ...others] = files.map((file) => source[file]!);
  return (
    <>
      <CodeBlock sample={main!} fold="peek" />
      {others.length > 0 ? (
        <>
          <p>
            And the {others.length} it uses. Other Brick UI components share
            them, so you may have some already.
          </p>
          <div className="stack">
            {others.map((sample) => (
              <CodeBlock key={sample.title} sample={sample} fold="closed" />
            ))}
          </div>
        </>
      ) : null}
    </>
  );
}
