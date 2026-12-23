import { describe, expect, it } from "vitest";
import {
  bodyRows,
  formatBytes,
  readBody,
  responseSize,
  statusTone,
  statusWords,
  type ApiResponse,
} from "../../registry/core/api-response";
import { findEndpoints, markFound } from "../../registry/core/endpoint-list";

const answer = (
  body: string,
  more: Partial<ApiResponse> = {},
): ApiResponse => ({ status: 200, body, durationMs: 1, ...more });
const rowsOf = (body: string, folded: string[] = [], limit = 300) => {
  const read = readBody(answer(body));
  if (read.kind !== "json") throw new Error(`It is ${read.kind}.`);
  return bodyRows(read.value, folded, limit);
};

describe("a body", () => {
  it("is a tree with the place of each value", () => {
    const { rows, more } = rowsOf('{"id":"a","items":[{"sku":"b"}],"none":{}}');
    expect(more).toBe(false);
    expect(
      rows.map((row) => [row.depth, row.name, row.text, row.mark]),
    ).toEqual([
      [0, null, "{ 3 }", null],
      [1, "id", '"a"', "id"],
      [1, "items", "[ 1 ]", "items"],
      [2, "0", "{ 1 }", "items"],
      [3, "sku", '"b"', "items.sku"],
      [1, "none", "{ }", "none"],
    ]);
  });

  it("folds one part and leaves the others", () => {
    const { rows } = rowsOf('{"a":{"b":1},"a/b":{"c":2}}', ["/a"]);
    expect(rows.map((row) => row.name)).toEqual([null, "a", "a/b", "c"]);
  });

  it("shows a number as it was sent", () => {
    const text = "[9007199254740993, 1.50, 1e400, 12]";
    expect(
      rowsOf(text)
        .rows.slice(1)
        .map((row) => row.text),
    ).toEqual(["9007199254740993", "1.5", "1e400", "12"]);
  });

  it("is cut when it is large, wide or deep", () => {
    const wide = JSON.stringify(Array.from({ length: 200_000 }, (_, i) => i));
    const before = performance.now();
    expect(rowsOf(wide)).toMatchObject({ more: true });
    expect(rowsOf(wide).rows).toHaveLength(300);
    expect(performance.now() - before).toBeLessThan(1500);
    const deep = `${"[".repeat(3000)}${"]".repeat(3000)}`;
    expect(rowsOf(deep).rows).toHaveLength(300);
    const [, long] = rowsOf(JSON.stringify(["x".repeat(5000)])).rows;
    expect(long).toMatchObject({ hidden: 3000 });
  });

  it("is text when it is not JSON, whatever it says it is", () => {
    const json = { headers: [["Content-Type", "application/json"]] } as const;
    expect(readBody(answer("<h1>502</h1>", json)).kind).toBe("text");
    expect(readBody(answer("{oops")).kind).toBe("text");
    expect(readBody(answer("true")).kind).toBe("text");
    expect(readBody(answer("true", json)).kind).toBe("json");
    expect(readBody(answer("")).kind).toBe("empty");
  });
});

it("has a size, a status and words for any answer", () => {
  expect(responseSize(answer("ü"))).toBe(2);
  expect(responseSize(answer("ü", { size: 9 }))).toBe(9);
  expect([193, 12_400, 999_960].map(formatBytes)).toEqual([
    "193 B",
    "12.4 kB",
    "1.0 MB",
  ]);
  expect(statusWords(201)).toBe("Created");
  expect(statusWords(418)).toBe("Client error");
  expect(statusWords(999)).toBe("Unknown status");
  expect([204, 304, 404, 500, 0].map(statusTone)).toEqual([
    "good",
    "running",
    "waiting",
    "bad",
    "bad",
  ]);
});

describe("the search over endpoints", () => {
  const endpoint = (method: string, path: string, title: string) => ({
    id: `${method} ${path}`,
    method,
    path,
    title,
    deprecated: false,
  });
  const groups = [
    {
      title: "Orders",
      endpoints: [
        endpoint("GET", "/orders", "List orders"),
        endpoint("POST", "/orders/{id}/refund", "Give the money back"),
      ],
    },
    { title: "", endpoints: [endpoint("GET", "/health", "Health")] },
  ];
  const ids = (query: string) =>
    findEndpoints(groups, query).flatMap((group) =>
      group.endpoints.map(({ id }) => id),
    );
  it("looks at the method, the path and the title, for every word", () => {
    expect(ids("money")).toEqual(["POST /orders/{id}/refund"]);
    expect(ids("get ORD")).toEqual(["GET /orders"]);
    expect(ids("  ")).toHaveLength(3);
    expect(ids("(")).toEqual([]);
  });
  it("marks what it found, as text", () => {
    expect(markFound("/orders/{id}", "{ID} or")).toEqual([
      { text: "/", found: false },
      { text: "or", found: true },
      { text: "ders/", found: false },
      { text: "{id}", found: true },
    ]);
    expect(markFound("İstanbul", "ist")).toEqual([
      { text: "İstanbul", found: false },
    ]);
  });
});
