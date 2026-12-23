import { useEffect, useState } from "react";
import type { CodeSample, DocPage } from "@/lib/docs-types";
import { Button } from "~registry/react/button";
import { Segmented } from "~registry/react/choice";
import { CodeBlock, Command } from "./code";

/** How to get an item: with the CLI, or by copying its files. */
export function Install({ item, page }: { item: string; page: DocPage }) {
  const [way, setWay] = useState<"command" | "manual">("command");
  const { npm, registries, files } = page.manual;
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
          <Command tool="shadcn" args={`add @brick/${item}`} />
          <p className="prose">
            The registry has to be in your <code>components.json</code>.{" "}
            <a href="/docs/installation#add-the-registry">Add it first</a>.
          </p>
        </>
      ) : (
        <>
          <p className="prose">
            {npm.length > 0
              ? "Install the packages, then copy the files into your components folder with the same paths."
              : "Copy the files into your components folder with the same paths."}
          </p>
          {npm.length > 0 ? <Command tool="add" args={npm.join(" ")} /> : null}
          {registries.map((address) => (
            <div key={address} className="flex flex-col gap-4">
              <p className="prose">
                It draws a texture with{" "}
                <a href="https://dithercn.dev">dithercn</a>, which its own
                registry has.
              </p>
              <Command tool="shadcn" args={`add ${address}`} />
            </div>
          ))}
          <Files files={files} />
          <p className="prose">
            Then add the two status colours from{" "}
            <a href="/docs/theming#status-colours">Theming</a> to your
            stylesheet.
          </p>
        </>
      )}
    </div>
  );
}

function Files({ files }: { files: string[] }) {
  const [source, setSource] = useState<Record<string, CodeSample> | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let current = true;
    setFailed(false);
    fetch("/source.json")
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
  }, [tries]);

  if (failed) {
    return (
      <p className="prose" role="alert">
        The files could not be loaded.{" "}
        <Button onClick={() => setTries(tries + 1)}>Try again</Button>
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {files.map((file) => {
        const sample = source?.[file];
        return (
          <details key={file} className="file">
            <summary>{file}</summary>
            {sample ? <CodeBlock sample={sample} /> : <p>Loading</p>}
          </details>
        );
      })}
    </div>
  );
}
