// @vitest-environment node
import { spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { readOperation, type ApiOperation } from "../../registry/core/api";
import type { ApiCall } from "../../registry/core/api-draft";
import {
  buildRequest,
  type BuiltRequest,
} from "../../registry/core/api-request";
import {
  LANGUAGES,
  sampleText,
  sampleTokens,
  secretName,
  type SampleLanguage,
} from "../../registry/core/api-samples";
import type { JsonValue } from "../../registry/core/format";

/*
 * The samples are run and not read: each one makes its call against something
 * that writes down what it was given, and that has to be the request which
 * `buildRequest` makes.
 */

const parameters = [
  { name: "id", in: "path" },
  { name: "q", in: "query" },
  { name: "tags", in: "query", schema: { type: "array", items: {} } },
  { name: "X-Note", in: "header" },
];
const operationOf = (type: string, more: object = {}) =>
  readOperation(
    {
      servers: [{ url: "https://api.shop.dev" }],
      paths: {
        "/orders/{id}": {
          post: {
            parameters,
            requestBody: { content: { [type]: { schema: {} } } },
            ...more,
          },
        },
      },
    },
    "POST /orders/{id}",
  )!;
const json = operationOf("application/json");

type Sent = Omit<BuiltRequest, "body"> & { body: string | null };

const run = (command: string, args: string[], input: string) => {
  const done = spawnSync(command, args, { input, encoding: "utf8" });
  if (done.status !== 0) throw new Error(done.stderr);
  return done.stdout;
};

const RUN: Record<SampleLanguage, (code: string) => Promise<Sent>> = {
  async curl(code) {
    const out = run(
      "bash",
      [],
      `TOKEN=t0k; PASSWORD=pw; API_KEY=k3y
curl() { for each in "$@"; do printf '%s\\0' "$each"; done; }
${code}
`,
    );
    const args = out.split("\0").slice(0, -1);
    const sent: Sent = { method: "GET", url: "", headers: {}, body: null };
    while (args.length > 0) {
      const each = args.shift()!;
      if (each === "-X") sent.method = args.shift()!;
      else if (each === "--head") sent.method = "HEAD";
      else if (each === "-d" || each === "--data-raw")
        sent.body = args.shift()!;
      else if (each === "-H") {
        const header = args.shift()!;
        const at = header.indexOf(": ");
        sent.headers[header.slice(0, at)] = header.slice(at + 2);
      } else sent.url += each;
    }
    return sent;
  },
  async typescript(code) {
    let sent: Sent | undefined;
    const fetch = async (url: string, init: Partial<Sent>) => {
      sent = { method: "GET", headers: {}, body: null, ...init, url };
      return { json: () => null };
    };
    const AsyncFunction = (async () => {}).constructor as FunctionConstructor;
    await new AsyncFunction("fetch", "token", "password", "apiKey", code)(
      fetch,
      "t0k",
      "pw",
      "k3y",
    );
    return sent!;
  },
  async python(code) {
    const out = run(
      "python3",
      ["-I", "-c", "import sys; exec(sys.stdin.read())"],
      `import json as J, sys, types
token, password, api_key = "t0k", "pw", "k3y"
class Answer:
  def json(self): return None
def request(method, url, headers={}, json=None, data=None, **more):
  body = J.dumps(json) if json is not None else data.decode() if data is not None else None
  print(J.dumps({"method": method, "url": url, "headers": headers, "body": body}))
  return Answer()
requests = types.ModuleType("requests")
requests.request = request
for each in ["get", "post", "put", "patch", "delete", "head"]:
  setattr(requests, each, lambda url, each=each, **more: request(each.upper(), url, **more))
sys.modules["requests"] = requests
${code}
`,
    );
    return JSON.parse(out) as Sent;
  },
};

const parsed = (body: string | null | undefined) => {
  if (body === null || body === undefined) return null;
  try {
    return JSON.parse(body) as JsonValue;
  } catch {
    return body;
  }
};
/** Runs the sample of a call, and compares it with the request itself. */
async function same(
  language: SampleLanguage,
  operation: ApiOperation,
  call: Partial<ApiCall>,
) {
  const full = { path: {}, query: {}, header: {}, cookie: {}, ...call };
  const code = sampleText(sampleTokens(language, operation, full));
  const sent = await RUN[language](code);
  const built = buildRequest(operation, full);
  expect(sent.url).toBe(built.url);
  expect(sent.method).toBe(built.method);
  expect(parsed(sent.body)).toEqual(parsed(built.body));
  // Python's `json=` adds the type by itself.
  const { "Content-Type": type, ...headers } = built.headers;
  const { "Content-Type": sentType = type, ...others } = sent.headers;
  expect([sentType, others]).toEqual([type, headers]);
  return { code, sent };
}

const HOSTILE = [
  `it's "quoted" and \\back\\slashed\\`,
  "$(touch /tmp/brick-owned) `id` $HOME ${HOME} !! %s %20",
  "'; rm -rf / #",
  "'\\''",
  "line one\nline two\r\n\ttab",
  '{token} {{x}} f"{1}"',
  "`${process.exit(1)}`",
  "\"\"\"'''",
  "</script><img src=x onerror=alert(1)>",
  "a\u202eb\u2028c\u0000d\u200de",
  "tag \u{e0061} and 👩‍👩‍👧 and ünï",
  "@/etc/passwd",
  "-o/tmp/x",
  "trailing\\",
];
const names = LANGUAGES.map(([language]) => language);

describe.each(names)("%s", (language) => {
  it.each(HOSTILE)("sends %j as it was typed", async (text) => {
    await same(language, json, {
      path: { id: text },
      query: { q: text, tags: [text, "b"] },
      header: { "X-Note": text },
      body: { [text]: text, list: [text, { deep: text }] },
    });
  });

  it("keeps numbers, true, false, null and empty things", async () => {
    await same(language, json, {
      body: {
        a: 1.5,
        b: -3,
        c: 1e21,
        d: true,
        e: false,
        f: null,
        g: [],
        h: {},
      },
    });
  });

  it("keeps a field called __proto__", async () => {
    const body = JSON.parse('{"__proto__":{"a":1},"b":2}') as JsonValue;
    const { sent } = await same(language, json, { body });
    expect(sent.body).toContain("__proto__");
  });

  it("sends a web form and plain text", async () => {
    await same(language, operationOf("application/x-www-form-urlencoded"), {
      body: { a: HOSTILE[0]!, "b&c": ["1", "2"] },
    });
    for (const body of HOSTILE.filter((text) => !text.includes("\0"))) {
      await same(language, operationOf("text/plain"), { body });
    }
  });

  it("puts names in place of secrets, and never what was typed", async () => {
    const operation = readOperation(
      {
        servers: [{ url: "https://api.shop.dev" }],
        security: [{ key: [], bearer: [] }],
        components: {
          securitySchemes: {
            key: { type: "apiKey", in: "query", name: "key" },
            bearer: { type: "http", scheme: "bearer" },
          },
        },
        paths: {
          "/sessions/{id}": {
            post: {
              requestBody: {
                content: {
                  "application/json": {
                    schema: {
                      type: "object",
                      properties: { password: { type: "string" } },
                    },
                  },
                },
              },
            },
          },
        },
      },
      "POST /sessions/{id}",
    )!;
    const code = sampleText(
      sampleTokens(language, operation, {
        path: {},
        query: {},
        header: {},
        cookie: {},
        body: { password: "hunter2" },
      }),
    );
    expect(code).not.toContain("hunter2");
    const sent = await RUN[language](code);
    expect(sent.headers.Authorization).toBe("Bearer t0k");
    // The path has no id yet, and says so.
    expect(sent.url).toBe("https://api.shop.dev/sessions/{id}?key=k3y");
    expect(parsed(sent.body)).toEqual({ password: "pw" });
  });
});

it("takes a hostile document for what it is", async () => {
  const path = '/x"; $(touch /tmp/brick-owned)`id`\n{a"b}/#c';
  const operation = readOperation(
    {
      servers: [{ url: "https://h$(id).dev" }],
      paths: { [path]: { get: {} } },
    },
    `GET ${path}`,
  )!;
  for (const language of names) {
    const { sent } = await same(language, operation, {});
    expect(sent.url).not.toMatch(/["`$\s#]/);
  }
});

describe("buildRequest", () => {
  const url = (parameter: object, value: JsonValue, path = "/a") => {
    const operation = readOperation(
      {
        servers: [{ url: "https://x.dev" }],
        paths: { [path]: { get: { parameters: [parameter] } } },
      },
      `GET ${path}`,
    )!;
    const { name, in: place } = parameter as { name: string; in: string };
    return buildRequest(operation, {
      path: {},
      query: {},
      header: {},
      cookie: {},
      [place]: { [name]: value },
    }).url;
  };
  const q = { name: "q", in: "query" };
  it("writes lists and objects the way the parameter asks for", () => {
    expect(url(q, ["a", "b"])).toBe("https://x.dev/a?q=a&q=b");
    expect(url({ ...q, explode: false }, ["a,", "b"])).toBe(
      "https://x.dev/a?q=a%2C,b",
    );
    expect(url({ ...q, style: "pipeDelimited" }, ["a", "b"])).toBe(
      "https://x.dev/a?q=a%7Cb",
    );
    expect(url({ ...q, style: "deepObject" }, { a: 1 })).toBe(
      "https://x.dev/a?q%5Ba%5D=1",
    );
    expect(url({ ...q, content: { "application/json": {} } }, { a: 1 })).toBe(
      "https://x.dev/a?q=%7B%22a%22%3A1%7D",
    );
    expect(url(q, "a", "/a?b=1")).toBe("https://x.dev/a?b=1&q=a");
  });

  it("does not leave the server that was named", () => {
    const id = { name: "id", in: "path" };
    expect(url(id, "../admin?x#y", "/a/{id}")).toBe(
      "https://x.dev/a/..%2Fadmin%3Fx%23y",
    );
    const operation = readOperation(
      { paths: { "//evil.example/{id}": { get: {} } } },
      "GET //evil.example/{id}",
    )!;
    const none = { path: {}, query: {}, header: {}, cookie: {} };
    expect(buildRequest(operation, none).url).toBe("/evil.example/{id}");
    expect(buildRequest(operation, none, "javascript:alert(1)").url).toBe(
      "/evil.example/{id}",
    );
  });

  it("does not let a header break out of its line", () => {
    const { headers } = buildRequest(json, {
      path: {},
      query: {},
      header: { "X-Note": "a\r\nX-Evil: 1" },
      cookie: {},
    });
    expect(headers).toEqual({ "X-Note": "a X-Evil: 1" });
  });
});

it("makes a variable out of any name", () => {
  expect(secretName("clientSecret", "curl")).toBe("CLIENT_SECRET");
  expect(secretName("api key", "typescript")).toBe("apiKey");
  expect(secretName("class", "python")).toBe("class_secret");
  expect(secretName("2; rm -rf /", "curl")).toBe("THE_2_RM_RF_SECRET");
  expect(secretName("", "typescript")).toBe("secret");
});
