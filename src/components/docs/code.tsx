import { FileCode, SquareTerminal } from "lucide-react";
import { useId, useState } from "react";
import type { CodeSample } from "@/lib/docs-types";
import { commandLine, packageManager, type PackageManager } from "@/lib/choice";
import { CopyButton } from "~registry/react/text-block";

/** Lines a folded block still shows. Fewer are not worth folding. */
const PEEK = 14;

/** Highlighted code with its file name, line numbers and a copy button. */
export function CodeBlock({
  sample,
  fold,
}: {
  sample: CodeSample;
  /** `peek` starts with the first lines, and `closed` with the name alone. */
  fold?: "peek" | "closed";
}) {
  const title = sample.title || "Example";
  const lines = sample.text.split("\n").length;
  const folds = fold === "closed" || (fold === "peek" && lines > PEEK);
  const [open, setOpen] = useState(!folds);
  const id = useId();
  const toggle = (
    <button
      type="button"
      className="expand"
      aria-expanded={open}
      aria-controls={id}
      aria-label={`${open ? "Collapse" : "Expand"} ${title}`}
      onClick={() => setOpen(!open)}
    >
      {open ? "Collapse" : "Expand"}
    </button>
  );
  return (
    <figure className="code-block" data-fold={open ? undefined : fold}>
      <figcaption>
        <FileCode aria-hidden="true" className="size-4 shrink-0" />
        <span className="min-w-0 flex-1 truncate text-foreground">{title}</span>
        {folds ? toggle : null}
        <CopyButton text={sample.text} label={`Copy ${title}`} />
      </figcaption>
      <pre
        id={id}
        tabIndex={0}
        aria-label={title}
        hidden={fold === "closed" && !open}
      >
        <code dangerouslySetInnerHTML={{ __html: sample.html }} />
      </pre>
      {fold === "peek" && !open ? <div className="more">{toggle}</div> : null}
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
  // The server does not know the choice, so its HTML has all of them, and CSS
  // shows one.
  const known = packageManager.useKnown();
  const command = commandLine(packageManager.use(), tool, args);
  return (
    <figure className="code-block">
      <figcaption>
        <SquareTerminal aria-hidden="true" className="size-4 shrink-0" />
        <div
          role="group"
          aria-label="Package manager"
          className="mr-auto flex gap-1"
        >
          {packageManager.options.map((each: PackageManager) => (
            <button
              key={each}
              type="button"
              className="tab"
              data-manager-tab={each}
              aria-pressed={each === known}
              onClick={() => packageManager.set(each)}
            >
              {each}
            </button>
          ))}
        </div>
        <CopyButton text={command} label="Copy command" />
      </figcaption>
      <pre tabIndex={0} aria-label="Command">
        {known ? (
          <code>{command}</code>
        ) : (
          packageManager.options.map((each) => (
            <code key={each} data-manager={each}>
              {commandLine(each, tool, args)}
            </code>
          ))
        )}
      </pre>
    </figure>
  );
}
