import type { EvalResult } from "@/components/brick/core/eval";
import { EvalTable } from "@/components/brick/eval-table";

const cases = [
  { id: "refund", name: "Refund over the limit asks a person" },
  { id: "tone", name: "Angry customer gets a calm answer" },
];
const columns = [
  { id: "main", label: "main" },
  { id: "branch", label: "new prompt" },
];

export function Evals({ results }: { results: EvalResult[] }) {
  return (
    <EvalTable
      cases={cases}
      columns={columns}
      results={results}
      baselineId="main"
    />
  );
}
