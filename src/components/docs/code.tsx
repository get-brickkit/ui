import { useState } from "react";
import type { CodeSample } from "@/lib/docs-types";
import { commandLine, packageManager, type PackageManager } from "@/lib/choice";
import { Button } from "~registry/react/button";
import { CopyButton } from "~registry/react/text-block";

/** Highlighted code with its file name, line numbers and a copy button. */
export function CodeBlock({
  sample,
  folds = false,
}: {
  sample: CodeSample;
  /** Shows the first lines only, with a button for the rest. */
  folds?: boolean;
}) {
  const [open, setOpen] = useState(!folds);
  const long = sample.text.split("\n").length > 14;
  return (
    <figure className="code-block">
      <figcaption>
        <span className="min-w-0 truncate">{sample.title || "Example"}</span>
        <CopyButton
          text={sample.text}
          label={`Copy ${sample.title || "code"}`}
        />
      </figcaption>
      <pre
        tabIndex={0}
        aria-label={sample.title || "Example"}
        data-folded={folds && long && !open ? "" : undefined}
      >
        <code dangerouslySetInnerHTML={{ __html: sample.html }} />
      </pre>
      {folds && long ? (
        <div className="fold">
          <Button aria-expanded={open} onClick={() => setOpen(!open)}>
            {open ? "Hide code" : "View code"}
          </Button>
        </div>
      ) : null}
    </figure>
  );
}

/** A command for the reader's own package manager. */
export function Command({
  tool,
  args,
}: {
  tool: "shadcn" | "add";
  args: string;
}) {
  const manager = packageManager.use();
  const command = commandLine(manager, tool, args);
  return (
    <figure className="code-block">
      <figcaption>
        <div role="group" aria-label="Package manager" className="flex gap-1">
          {packageManager.options.map((each: PackageManager) => (
            <button
              key={each}
              type="button"
              className="tab"
              aria-pressed={each === manager}
              onClick={() => packageManager.set(each)}
            >
              {each}
            </button>
          ))}
        </div>
        <CopyButton text={command} label="Copy command" />
      </figcaption>
      <pre tabIndex={0} aria-label="Command">
        <code>{command}</code>
      </pre>
    </figure>
  );
}
