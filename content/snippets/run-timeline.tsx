import { useState } from "react";
import type { RunState } from "@/components/brick/core/run-state";
import { itemOfRow } from "@/components/brick/core/timeline";
import { RunTimeline } from "@/components/brick/run-timeline";

export function Timeline({ run }: { run: RunState }) {
  const [value, setValue] = useState<string | null>(null);
  const item = value === null ? undefined : itemOfRow(run, value);
  return (
    <>
      <RunTimeline run={run} value={value} onValueChange={setValue} />
      <p>{item?.kind === "tool" ? item.name : null}</p>
    </>
  );
}
