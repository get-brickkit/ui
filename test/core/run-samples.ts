import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SampleLanguage } from "../../registry/core/api-samples";
import type { BuiltRequest } from "../../registry/core/api-request";

/*
 * Runs samples in their own language. Each one makes its call with a client
 * that writes down what it was given, so nothing goes to the network and no
 * package is needed. All samples of a language are one program, because
 * compiling each of them alone takes minutes.
 *
 * The code of a sample is not changed. Only its imports move to the top of the
 * program, and Java's import of the client goes, because that is the stand-in.
 */

export type Sent = Omit<BuiltRequest, "body"> & { body: string | null };

const run = (command: string, args: string[], input = "", cwd?: string) => {
  const done = spawnSync(command, args, {
    input,
    encoding: "utf8",
    maxBuffer: 1 << 28,
    env: {
      ...process.env,
      LC_ALL: "C.UTF-8",
      DOTNET_CLI_TELEMETRY_OPTOUT: "1",
      DOTNET_NOLOGO: "1",
      // A build server that stays would keep the output open.
      MSBUILDDISABLENODEREUSE: "1",
    },
    ...(cwd ? { cwd } : {}),
  });
  if (done.error) throw done.error;
  if (done.status !== 0) {
    throw new Error(`${command}: ${done.stderr || done.stdout}`);
  }
  return done.stdout;
};

/** Writes the files of a program, runs its commands and reads what the last one says. */
function program(
  files: Record<string, string>,
  ...commands: Array<[command: string, ...args: string[]]>
): Sent[] {
  const folder = mkdtempSync(join(tmpdir(), "brick-samples-"));
  try {
    for (const [name, text] of Object.entries(files)) {
      writeFileSync(join(folder, name), text);
    }
    const out = commands
      .map(([command, ...args]) => run(command, args, "", folder))
      .at(-1)!;
    return out
      .split("\n")
      .filter((line) => line.startsWith("{"))
      .map((line) => JSON.parse(line) as Sent);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** Takes the lines that match out of every sample, for the top of the program. */
function hoist(codes: string[], pattern: RegExp) {
  const lines = new Set<string>();
  const rest = codes.map((code) =>
    code.replaceAll(pattern, (line) => {
      lines.add(line.trim());
      return "";
    }),
  );
  return { top: [...lines].join("\n"), rest };
}

const each = (
  codes: string[],
  write: (code: string, index: number) => string,
) => codes.map(write).join("\n");

function curl(codes: string[]): Sent[] {
  return codes.map((code) => {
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
      const arg = args.shift()!;
      if (arg === "-X") sent.method = args.shift()!;
      else if (arg === "--head") sent.method = "HEAD";
      else if (arg === "-d" || arg === "--data-raw") sent.body = args.shift()!;
      else if (arg === "-H") {
        const header = args.shift()!;
        const at = header.indexOf(": ");
        sent.headers[header.slice(0, at)] = header.slice(at + 2);
      } else sent.url += arg;
    }
    return sent;
  });
}

const typescript = (codes: string[]): Promise<Sent[]> =>
  Promise.all(
    codes.map(async (code) => {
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
    }),
  );

const python = (codes: string[]) =>
  program(
    {
      "main.py": `import json as J, sys, types
class Answer:
  def json(self): return None
def request(method, url, headers={}, json=None, data=None, **more):
  body = J.dumps(json) if json is not None else data if isinstance(data, str) else data.decode() if data is not None else None
  print(J.dumps({"method": method, "url": url, "headers": headers, "body": body}))
  return Answer()
requests = types.ModuleType("requests")
requests.request = request
for each in ["get", "post", "put", "patch", "delete", "head"]:
  setattr(requests, each, lambda url, each=each, **more: request(each.upper(), url, **more))
sys.modules["requests"] = requests
for code in J.loads(${JSON.stringify(JSON.stringify(codes))}):
  exec(code, {"token": "t0k", "password": "pw", "api_key": "k3y"})
`,
    },
    ["python3", "-I", "main.py"],
  );

function go(codes: string[]) {
  const names = new Set(["bytes", "encoding/json", "io", "net/http", "os"]);
  const bodies = codes.map((code) =>
    code.replace(/^import \(\n([^)]*)\)\n/, (_, list: string) => {
      for (const [, name] of list.matchAll(/"(.+)"/g)) names.add(name!);
      return "";
    }),
  );
  return program(
    {
      "main.go": `package main

import (
${[...names, "strings"]
  .filter((name, at, all) => all.indexOf(name) === at)
  .map((name) => `\t"${name}"`)
  .join("\n")}
)

const token, password, apiKey = "t0k", "pw", "k3y"

type recorder struct{}

func (recorder) RoundTrip(r *http.Request) (*http.Response, error) {
	headers := map[string]string{}
	for name := range r.Header {
		headers[name] = r.Header.Get(name)
	}
	var body any
	if r.Body != nil {
		text, _ := io.ReadAll(r.Body)
		body = string(text)
	}
	json.NewEncoder(os.Stdout).Encode(map[string]any{"method": r.Method, "url": r.URL.String(), "headers": headers, "body": body})
	return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader("null")), Request: r}, nil
}

var _ = bytes.NewReader

func main() {
	http.DefaultTransport = recorder{}
${each(codes, (_, index) => `\ts${index}()`)}
}
${each(bodies, (code, index) => `func s${index}() {\n${code}\n}`)}
`,
    },
    ["go", "run", "main.go"],
  );
}

const ruby = (codes: string[]) =>
  program(
    {
      "main.rb": `require "json"
require "net/http"
token, password, api_key = "t0k", "pw", "k3y"
Answer = Struct.new(:body)
Recorder = Object.new
def Recorder.request(r)
  puts JSON.generate({ method: r.method, url: r.uri.to_s, headers: r.each_header.to_h, body: r.body })
  Answer.new("null")
end
def (Net::HTTP).start(host, port, **more) = yield(Recorder)
${each(codes, (code) => `-> {\n${code}\n}.call`)}
`,
    },
    ["ruby", "main.rb"],
  );

const php = (codes: string[]) =>
  program(
    {
      // A function of the same namespace comes before the one of PHP itself.
      "main.php": `<?php
namespace {
  foreach (["NOBODY" => 44, "CUSTOMREQUEST" => 10036, "HTTPHEADER" => 10023, "POSTFIELDS" => 10015, "RETURNTRANSFER" => 19913] as $name => $number) {
    defined("CURLOPT_$name") || define("CURLOPT_$name", $number);
  }
}
namespace samples {
  function curl_init($url) { return (object) ["url" => $url, "options" => []]; }
  function curl_setopt_array($curl, $options) { $curl->options = $options; }
  function curl_exec($curl) {
    $headers = [];
    foreach ($curl->options[CURLOPT_HTTPHEADER] ?? [] as $header) {
      [$name, $value] = explode(": ", $header, 2);
      $headers[$name] = $value;
    }
    echo json_encode([
      "method" => $curl->options[CURLOPT_CUSTOMREQUEST] ?? (isset($curl->options[CURLOPT_NOBODY]) ? "HEAD" : "GET"),
      "url" => $curl->url,
      "headers" => (object) $headers,
      "body" => $curl->options[CURLOPT_POSTFIELDS] ?? null,
    ], JSON_THROW_ON_ERROR), "\\n";
    return "null";
  }
  $token = "t0k"; $password = "pw"; $apiKey = "k3y";
${each(codes, (code) => code.replace("<?php\n\n", ""))}
}
`,
    },
    ["php", "main.php"],
  );

function java(codes: string[]) {
  const { top, rest } = hoist(codes, /^import .+\n/gm);
  return program(
    {
      "Main.java": `${top.replace("import java.net.http.HttpClient;", "")}
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.concurrent.Flow;

public class Main {
  static final String token = "t0k", password = "pw", apiKey = "k3y";
${each(rest, (code, index) => `  static void s${index}() throws Exception {\n${code}\n}`)}
  public static void main(String[] args) throws Exception {
${each(codes, (_, index) => `    s${index}();`)}
  }
}

class HttpClient {
  static class Answer {
    String body() { return "null"; }
  }
  static HttpClient newHttpClient() { return new HttpClient(); }
  static String quoted(String text) {
    var out = new StringBuilder("\\"");
    for (char each : text.toCharArray()) {
      if (each < 32 || each > 126 || each == '"' || each == '\\\\') out.append(String.format("\\\\u%04x", (int) each));
      else out.append(each);
    }
    return out.append('"').toString();
  }
  static String read(HttpRequest request) {
    if (request.bodyPublisher().isEmpty() || request.bodyPublisher().get().contentLength() == 0) return "null";
    var bytes = new java.io.ByteArrayOutputStream();
    request.bodyPublisher().get().subscribe(new Flow.Subscriber<ByteBuffer>() {
      public void onSubscribe(Flow.Subscription all) { all.request(Long.MAX_VALUE); }
      public void onNext(ByteBuffer part) { while (part.hasRemaining()) bytes.write(part.get()); }
      public void onError(Throwable error) { throw new RuntimeException(error); }
      public void onComplete() {}
    });
    return quoted(new String(bytes.toByteArray(), StandardCharsets.UTF_8));
  }
  Answer send(HttpRequest request, HttpResponse.BodyHandler<String> handler) {
    var headers = new ArrayList<String>();
    request.headers().map().forEach((name, values) -> headers.add(quoted(name) + ":" + quoted(values.get(0))));
    System.out.println("{\\"method\\":" + quoted(request.method()) + ",\\"url\\":" + quoted(request.uri().toString())
      + ",\\"headers\\":{" + String.join(",", headers) + "},\\"body\\":" + read(request) + "}");
    return new Answer();
  }
}
`,
    },
    ["java", "-Dfile.encoding=UTF-8", "Main.java"],
  );
}

function csharp(codes: string[]) {
  const { top, rest } = hoist(codes, /^using [\w.]+;\n/gm);
  const [major] = run("dotnet", ["--version"]).split(".");
  return program(
    {
      "Samples.csproj": `<Project Sdk="Microsoft.NET.Sdk">
  <PropertyGroup>
    <OutputType>Exe</OutputType>
    <TargetFramework>net${major}.0</TargetFramework>
    <Nullable>enable</Nullable>
    <ImplicitUsings>enable</ImplicitUsings>
    <UseAppHost>false</UseAppHost>
    <UseSharedCompilation>false</UseSharedCompilation>
  </PropertyGroup>
</Project>
`,
      // A class of the program comes before the one that it is "using".
      "Program.cs": `${top}

static class Samples {
  const string token = "t0k", password = "pw", apiKey = "k3y";
${each(rest, (code, index) => `  static async Task S${index}() {\n${code}\n}`)}
  static async Task Main() {
${each(codes, (_, index) => `    await S${index}();`)}
  }
}

class HttpClient : IDisposable {
  public void Dispose() {}
  public async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request) {
    var headers = new Dictionary<string, string>();
    foreach (var each in request.Headers.NonValidated) headers[each.Key] = each.Value.ToString();
    if (request.Content?.Headers.ContentType is { } type) headers["Content-Type"] = type.ToString();
    Console.WriteLine(System.Text.Json.JsonSerializer.Serialize(new Dictionary<string, object?> {
      ["method"] = request.Method.Method,
      ["url"] = request.RequestUri!.OriginalString,
      ["headers"] = headers,
      ["body"] = request.Content is null ? null : await request.Content.ReadAsStringAsync(),
    }));
    return new HttpResponseMessage { Content = System.Net.Http.Json.JsonContent.Create(1) };
  }
}
`,
    },
    ["dotnet", "run"],
  );
}

const rust = (codes: string[]) =>
  program(
    {
      "main.rs": `#![allow(warnings)]
use std::{future::Future, pin::pin, task::{Context, Waker}};

mod serde_json {
    pub enum Value { Null, Json(String), Array(Vec<Value>), Object(Vec<(String, Value)>) }
    pub fn quoted(text: &str) -> String {
        let mut out = String::from("\\"");
        for each in text.chars() {
            match each {
                '"' | '\\\\' => { out.push('\\\\'); out.push(each) }
                each if (each as u32) < 32 => out.push_str(&format!("\\\\u{:04x}", each as u32)),
                each => out.push(each),
            }
        }
        out + "\\""
    }
    impl From<&str> for Value { fn from(it: &str) -> Self { Value::Json(quoted(it)) } }
    impl From<bool> for Value { fn from(it: bool) -> Self { Value::Json(it.to_string()) } }
    impl From<i32> for Value { fn from(it: i32) -> Self { Value::Json(it.to_string()) } }
    impl From<i64> for Value { fn from(it: i64) -> Self { Value::Json(it.to_string()) } }
    impl From<f64> for Value { fn from(it: f64) -> Self { Value::Json(it.to_string()) } }
    impl std::fmt::Display for Value {
        fn fmt(&self, f: &mut std::fmt::Formatter) -> std::fmt::Result {
            let text = match self {
                Value::Null => "null".into(),
                Value::Json(it) => it.clone(),
                Value::Array(all) => format!("[{}]", all.iter().map(|it| it.to_string()).collect::<Vec<_>>().join(",")),
                Value::Object(all) => format!("{{{}}}", all.iter().map(|(name, it)| format!("{}:{it}", quoted(name))).collect::<Vec<_>>().join(",")),
            };
            f.write_str(&text)
        }
    }
    macro_rules! json {
        (@list $all:ident) => {};
        (@list $all:ident - $it:literal $(, $($rest:tt)*)?) => { $all.push(serde_json::json!(-$it)); serde_json::json!(@list $all $($($rest)*)?); };
        (@list $all:ident $it:tt $(, $($rest:tt)*)?) => { $all.push(serde_json::json!($it)); serde_json::json!(@list $all $($($rest)*)?); };
        (@object $all:ident) => {};
        (@object $all:ident $name:literal : - $it:literal $(, $($rest:tt)*)?) => { $all.push(($name.to_string(), serde_json::json!(-$it))); serde_json::json!(@object $all $($($rest)*)?); };
        (@object $all:ident $name:literal : $it:tt $(, $($rest:tt)*)?) => { $all.push(($name.to_string(), serde_json::json!($it))); serde_json::json!(@object $all $($($rest)*)?); };
        (null) => { serde_json::Value::Null };
        ([$($rest:tt)*]) => {{ let mut all: Vec<serde_json::Value> = vec![]; serde_json::json!(@list all $($rest)*); serde_json::Value::Array(all) }};
        ({$($rest:tt)*}) => {{ let mut all: Vec<(String, serde_json::Value)> = vec![]; serde_json::json!(@object all $($rest)*); serde_json::Value::Object(all) }};
        ($it:expr) => { serde_json::Value::from($it) };
    }
    pub(crate) use json;
}

mod reqwest {
    use super::serde_json::{quoted, Value};
    #[derive(Debug)]
    pub enum Method { OPTIONS, TRACE }
    #[derive(Default)]
    pub struct Client { method: String, url: String, headers: Vec<(String, String)>, body: Option<String> }
    pub struct Response;
    impl Client {
        pub fn new() -> Self { Self::default() }
        pub fn request(self, method: Method, url: impl Into<String>) -> Self { Self { method: format!("{method:?}"), url: url.into(), ..self } }
        pub fn get(self, url: impl Into<String>) -> Self { Self { method: "GET".into(), url: url.into(), ..self } }
        pub fn head(self, url: impl Into<String>) -> Self { Self { method: "HEAD".into(), url: url.into(), ..self } }
        pub fn post(self, url: impl Into<String>) -> Self { Self { method: "POST".into(), url: url.into(), ..self } }
        pub fn put(self, url: impl Into<String>) -> Self { Self { method: "PUT".into(), url: url.into(), ..self } }
        pub fn patch(self, url: impl Into<String>) -> Self { Self { method: "PATCH".into(), url: url.into(), ..self } }
        pub fn delete(self, url: impl Into<String>) -> Self { Self { method: "DELETE".into(), url: url.into(), ..self } }
        pub fn header(mut self, name: &str, value: impl Into<String>) -> Self { self.headers.push((name.into(), value.into())); self }
        pub fn json(self, value: &Value) -> Self { Self { body: Some(value.to_string()), ..self } }
        pub fn body(self, text: impl Into<String>) -> Self { Self { body: Some(text.into()), ..self } }
        pub async fn send(self) -> Result<Response, ()> {
            let headers: Vec<_> = self.headers.iter().map(|(name, value)| format!("{}:{}", quoted(name), quoted(value))).collect();
            println!("{{\\"method\\":{},\\"url\\":{},\\"headers\\":{{{}}},\\"body\\":{}}}", quoted(&self.method), quoted(&self.url), headers.join(","), self.body.map_or("null".into(), |it| quoted(&it)));
            Ok(Response)
        }
    }
    impl Response { pub async fn json(self) -> Result<Value, ()> { Ok(Value::Null) } }
}

const token: &str = "t0k";
const password: &str = "pw";
const api_key: &str = "k3y";
${each(codes, (code, index) => `async fn s${index}() -> Result<(), ()> {\n${code}\nOk(())\n}`)}
fn main() {
    let mut context = Context::from_waker(Waker::noop());
${each(codes, (_, index) => `    assert!(pin!(s${index}()).poll(&mut context).is_ready());`)}
}
`,
    },
    ["rustc", "--edition", "2021", "-o", "samples", "main.rs"],
    ["./samples"],
  );

function swift(codes: string[]) {
  const { top, rest } = hoist(codes, /^import .+\n/gm);
  return program(
    {
      // A class of the program comes before the one that it imports.
      "main.swift": `${top}
#if canImport(FoundationNetworking)
import FoundationNetworking
#endif

let token = "t0k", password = "pw", apiKey = "k3y"

final class URLSession: Sendable {
  static let shared = URLSession()
  func data(for request: URLRequest) async throws -> (Data, URLResponse) {
    let sent: [String: Any] = [
      "method": request.httpMethod ?? "GET",
      "url": request.url!.absoluteString,
      "headers": request.allHTTPHeaderFields ?? [:],
      "body": request.httpBody.map { String(decoding: $0, as: UTF8.self) as Any } ?? NSNull(),
    ]
    print(String(decoding: try JSONSerialization.data(withJSONObject: sent), as: UTF8.self))
    return (Data("{}".utf8), URLResponse(url: request.url!, mimeType: nil, expectedContentLength: 0, textEncodingName: nil))
  }
}

${each(rest, (code, index) => `func s${index}() async throws {\n${code}\n}`)}
${each(codes, (_, index) => `try await s${index}()`)}
`,
    },
    ["swiftc", "-o", "samples", "main.swift"],
    ["./samples"],
  );
}

const starts = (command: string, ...args: string[]) =>
  spawnSync(command, args).status === 0;

/** What each language needs, and whether it is on this computer. */
export const RUNNERS: Record<
  SampleLanguage,
  {
    needs: string;
    isHere: () => boolean;
    run: (codes: string[]) => Sent[] | Promise<Sent[]>;
  }
> = {
  curl: { needs: "bash", isHere: () => true, run: curl },
  typescript: { needs: "nothing", isHere: () => true, run: typescript },
  python: {
    needs: "python3",
    isHere: () => starts("python3", "--version"),
    run: python,
  },
  go: { needs: "go", isHere: () => starts("go", "version"), run: go },
  ruby: { needs: "ruby", isHere: () => starts("ruby", "--version"), run: ruby },
  php: { needs: "php", isHere: () => starts("php", "--version"), run: php },
  java: {
    needs: "java 11",
    // Older ones do not know this way to ask.
    isHere: () => starts("java", "--version"),
    run: java,
  },
  csharp: {
    needs: "dotnet",
    isHere: () => starts("dotnet", "--version"),
    run: csharp,
  },
  rust: {
    needs: "rustc",
    isHere: () => starts("rustc", "--version"),
    run: rust,
  },
  swift: {
    needs: "swiftc",
    isHere: () => starts("swiftc", "--version"),
    run: swift,
  },
};
