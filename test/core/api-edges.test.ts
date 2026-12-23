// @vitest-environment node
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { readOperation } from "../../registry/core/api";
import {
  formSections,
  readDraft,
  startDraft,
  type ApiCall,
} from "../../registry/core/api-draft";
import { buildRequest } from "../../registry/core/api-request";
import { sampleText, sampleTokens } from "../../registry/core/api-samples";
import { revealHidden } from "../../registry/core/format";

const NOTHING: ApiCall = { path: {}, query: {}, header: {}, cookie: {} };
const withBody = (schema: object) =>
  readOperation(
    {
      paths: {
        "/a": {
          post: {
            requestBody: {
              required: true,
              content: { "application/json": { schema } },
            },
          },
        },
      },
    },
    "POST /a",
  )!;

describe("a form", () => {
  it("opens an object that has to be there, also when the example leaves it out", () => {
    const operation = withBody({
      type: "object",
      required: ["name", "address"],
      example: { name: "Ana" },
      properties: {
        name: { type: "string" },
        address: { type: "object", properties: { city: { type: "string" } } },
      },
    });
    const draft = startDraft(operation);
    expect(draft.body).toEqual({ name: "Ana", address: { city: "" } });
    expect(JSON.stringify(formSections(operation, draft, new Map()))).toContain(
      '"city"',
    );
    expect(readDraft(operation, draft).errors.size).toBe(0);
  });

  it("sends a list without items when the list has to be there", () => {
    const list = { type: "array", items: { type: "string" } };
    const properties = { tags: list, more: list };
    const read = (schema: object) => {
      const operation = withBody(schema);
      return readDraft(operation, startDraft(operation));
    };
    const fine = read({ type: "object", required: ["tags"], properties });
    expect(fine.errors.size).toBe(0);
    expect(fine.call.body).toEqual({ tags: [] });
    const few = read({
      type: "object",
      required: ["tags"],
      properties: { tags: { ...list, minItems: 1, items: { type: "object" } } },
    });
    expect(few.errors.size).toBeGreaterThan(0);
  });
});

it("skips a server that cannot be called for one that can", () => {
  const operation = readOperation(
    {
      servers: [{ url: "ftp://old.shop.dev" }, { url: "https://api.shop.dev" }],
      paths: { "/a": { get: { servers: [{ url: "javascript:alert(1)" }] } } },
    },
    "GET /a",
  )!;
  expect(operation.server).toBe("https://api.shop.dev");
});

it("makes headers that fetch takes, whatever somebody types", () => {
  const operation = readOperation(
    {
      paths: {
        "/a": {
          get: {
            parameters: [
              { name: "X-Note", in: "header" },
              { name: "seen", in: "cookie" },
            ],
          },
        },
      },
    },
    "GET /a",
  )!;
  const text = "ünï 日本 \u{1f44d}";
  const { headers } = buildRequest(operation, {
    ...NOTHING,
    header: { "X-Note": text },
    cookie: { seen: text },
  });
  expect(() => new Headers(headers)).not.toThrow();
  expect(headers["X-Note"]).toBe("ünï %E6%97%A5%E6%9C%AC %F0%9F%91%8D");
});

describe("cURL", () => {
  const shell = (code: string) =>
    spawnSync("bash", [], {
      input: `ID_SECRET=s3cret\ncurl() { printf '%s\\0' "$@"; }\n${code}\n`,
      encoding: "utf8",
    }).stdout.split("\0");

  it("ends the name of a secret where it ends", () => {
    const operation = readOperation(
      {
        servers: [{ url: "https://x.dev" }],
        paths: {
          "/files/{id}_raw": {
            get: {
              parameters: [
                {
                  name: "id",
                  in: "path",
                  schema: { type: "string", format: "password" },
                },
              ],
            },
          },
        },
      },
      "GET /files/{id}_raw",
    )!;
    const code = sampleText(
      sampleTokens("curl", operation, { ...NOTHING, path: { id: "typed" } }),
    );
    expect(code).not.toContain("typed");
    expect(shell(code)).toContain("https://x.dev/files/s3cret_raw");
  });

  it("shows every character that it sends", () => {
    const operation = readOperation(
      {
        servers: [{ url: "https://x.dev" }],
        paths: {
          "/a": { post: { requestBody: { content: { "text/plain": {} } } } },
        },
      },
      "POST /a",
    )!;
    for (const body of ["a\u202eb", "it's $HOME \u200b\u00ad`id`"]) {
      const code = sampleText(
        sampleTokens("curl", operation, { ...NOTHING, body }),
      );
      expect(revealHidden(code)).toBe(code);
      expect(shell(code)).toContain(body);
    }
  });
});
