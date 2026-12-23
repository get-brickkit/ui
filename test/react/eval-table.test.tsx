import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { EvalTable } from "~registry/react/eval-table";

afterEach(cleanup);

const cases = [{ id: "a", name: "Refund" }];
const results = ["old", "new"].map((columnId, index) => ({
  caseId: "a",
  columnId,
  status: index === 0 ? ("pass" as const) : ("fail" as const),
  actual: "",
}));
const columns = ["old", "new"].map((id) => ({ id, label: id }));

it("compares with the first column, also when the columns come later", () => {
  const view = render(
    <EvalTable cases={[]} columns={[]} results={[]} loading />,
  );
  view.rerender(
    <EvalTable cases={cases} columns={columns} results={results} />,
  );
  screen.getByText("Baseline");
  screen.getByText("1 regression");
  // It does not go over to another column when that one goes away.
  view.rerender(
    <EvalTable cases={cases} columns={columns.slice(1)} results={results} />,
  );
  expect(screen.queryByText("Baseline")).toBeNull();
});
