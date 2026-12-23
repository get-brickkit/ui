import { quoteJson } from "./format";
import {
  call,
  escaper,
  joinedText,
  plain,
  secretName,
  string,
  valueTokens,
  word,
  type CodeToken,
  type Literals,
  type SampleCall,
} from "./sample-parts";

const inside = escaper((code) =>
  // Java has no other way to write a character that needs two parts.
  [...Array(code > 0xffff ? 2 : 1).keys()]
    .map((index) => String.fromCodePoint(code).charCodeAt(index))
    .map((part) => `\\u${part.toString(16).padStart(4, "0")}`)
    .join(""),
);

/** Java has no JSON of its own, so the body is a text, line by line. */
const LITERALS: Literals = {
  line: (indent) => `"\n  + "${indent}`,
  text: (text) => inside(quoteJson(text)),
  secret: (words) => string(`\\"" + ${secretName(words, "camel")} + "\\"`),
};

export function javaTokens(request: SampleCall): CodeToken[] {
  const { method, address, headers, body } = request;
  const imports = ["URI", "http.HttpClient", "http.HttpRequest"];
  return [
    ...[...imports, "http.HttpResponse"].flatMap((name) => [
      word("import"),
      plain(` java.net.${name};\n`),
    ]),
    plain("\n"),
    ...(body
      ? [
          word("var"),
          plain(" body = "),
          ...(body.kind === "text"
            ? joinedText(body.parts, inside)
            : [
                string('"'),
                ...valueTokens(body.value, body.schema, LITERALS),
                string('"'),
              ]),
          plain(";\n"),
        ]
      : []),
    word("var"),
    plain(" request = HttpRequest."),
    call("newBuilder"),
    plain("()\n  ."),
    call("uri"),
    plain("(URI.create("),
    ...joinedText(address, inside),
    plain("))\n"),
    ...headers.flatMap(([name, parts]) => [
      plain("  ."),
      call("header"),
      plain("("),
      string(`"${inside(name)}"`),
      plain(", "),
      ...joinedText(parts, inside),
      plain(")\n"),
    ]),
    ...(method === "GET"
      ? []
      : [
          plain("  ."),
          call("method"),
          plain("("),
          string(`"${method}"`),
          plain(
            `, HttpRequest.BodyPublishers.${body ? "ofString(body)" : "noBody()"})\n`,
          ),
        ]),
    plain("  ."),
    call("build"),
    plain("();\n"),
    word("var"),
    plain(" response = HttpClient."),
    call("newHttpClient"),
    plain("()\n  ."),
    call("send"),
    plain("(request, HttpResponse.BodyHandlers.ofString());\n"),
    word("var"),
    plain(" data = response."),
    call("body"),
    plain("();"),
  ];
}
