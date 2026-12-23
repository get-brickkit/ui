import { useState } from "react";
import { Command } from "@/components/docs/code";
import type { CodeSample } from "@/lib/docs-types";
import { Segmented } from "~registry/react/choice";
import { CopyButton } from "~registry/react/text-block";
import card from "@/generated/metric-card.json";

const FILES: readonly CodeSample[] = card;

export default function FilesBox() {
  const [title, setTitle] = useState(FILES[0]!.title);
  const { text, html } = FILES.find((each) => each.title === title)!;
  return (
    <div className="files">
      <Command tool="shadcn" args="add @brick/metric-card" />
      <figure className="code-block">
        <figcaption>
          <span className="mr-auto min-w-0">
            <Segmented
              label="File"
              value={title}
              onValueChange={setTitle}
              options={FILES.map(
                (each) =>
                  [each.title, each.title.replace("components/", "")] as const,
              )}
            />
          </span>
          <CopyButton text={text} label={`Copy ${title}`} />
        </figcaption>
        <pre key={title} tabIndex={0} aria-label={title}>
          <code dangerouslySetInnerHTML={{ __html: html }} />
        </pre>
      </figure>
    </div>
  );
}
