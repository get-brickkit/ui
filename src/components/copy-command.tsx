import { CopyButton } from "~registry/react/text-block";

/** A shell command in a box, with a button that copies it. */
export function CopyCommand({ command }: { command: string }) {
  return (
    <div className="flex max-w-full min-w-0 items-center gap-2 rounded-md border border-border bg-card py-1.5 pr-1.5 pl-3.5">
      <code
        // It scrolls when the window is narrow.
        tabIndex={0}
        className="min-w-0 flex-1 overflow-x-auto py-1 font-mono text-[13px] whitespace-nowrap"
      >
        {command}
      </code>
      <CopyButton text={command} label="Copy command" />
    </div>
  );
}
