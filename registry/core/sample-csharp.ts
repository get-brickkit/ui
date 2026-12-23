import type { RequestPart } from "./api-request";
import {
  call,
  capital,
  escaper,
  hasSecret,
  inFours,
  plain,
  quotedText,
  secretName,
  string,
  typedNumber,
  valueTokens,
  withoutJsonType,
  word,
  type CodeToken,
  type Literals,
  type SampleCall,
} from "./sample-parts";

const inside = escaper(inFours);
const quoted = (text: string) => `"${inside(text)}"`;
function written(parts: RequestPart[]) {
  const hides = hasSecret(parts);
  return quotedText(parts, {
    open: hides ? '$"' : '"',
    inside: (text) =>
      hides ? inside(text).replaceAll(/[{}]/g, "$&$&") : inside(text),
    name: (secret) => `{${secretName(secret, "camel")}}`,
  });
}

const LITERALS: Literals = {
  object: () => ["new Dictionary<string, object?> {", "}"],
  list: ["new object?[] {", "}"],
  emptyObject: "new Dictionary<string, object?>()",
  emptyList: "new object?[0]",
  key: (name) => `[${quoted(name)}]`,
  colon: " = ",
  text: quoted,
  secret: (words) => plain(secretName(words, "camel")),
  number: typedNumber,
};

export function csharpTokens(request: SampleCall): CodeToken[] {
  const { method, address, headers, body } = request;
  const isUsual = withoutJsonType(request).length < headers.length;
  const using = (name: string) => [word("using"), plain(` ${name};\n`)];
  return [
    ...(body && !isUsual ? using("System.Net.Http.Headers") : []),
    ...using("System.Net.Http.Json"),
    ...using("System.Text.Json"),
    plain("\n"),
    word("using var"),
    plain(" client = "),
    word("new"),
    plain(" HttpClient();\n"),
    word("var"),
    plain(" request = "),
    word("new"),
    plain(` HttpRequestMessage(HttpMethod.${capital(method)}, `),
    ...written(address),
    plain(");\n"),
    ...headers
      // This one belongs to the content.
      .filter(([name]) => name !== "Content-Type")
      .flatMap(([name, parts]) => [
        plain("request.Headers."),
        call("TryAddWithoutValidation"),
        plain("("),
        string(quoted(name)),
        plain(", "),
        ...written(parts),
        plain(");\n"),
      ]),
    ...(body
      ? [
          plain("request.Content = "),
          ...(body.kind === "text"
            ? [word("new"), plain(" StringContent("), ...written(body.parts)]
            : [
                plain("JsonContent."),
                call("Create"),
                plain("("),
                // Null alone does not say what type it has.
                ...(body.value === null ? [plain("(object?)")] : []),
                ...valueTokens(body.value, body.schema, LITERALS),
              ]),
          ...(isUsual
            ? []
            : [
                plain(", MediaTypeHeaderValue."),
                call("Parse"),
                plain("("),
                string(quoted(body.type)),
                plain(")"),
              ]),
          plain(");\n"),
        ]
      : []),
    plain("\n"),
    word("var"),
    plain(" response = "),
    word("await"),
    plain(" client."),
    call("SendAsync"),
    plain("(request);\n"),
    word("var"),
    plain(" data = "),
    word("await"),
    plain(" response.Content."),
    call("ReadFromJsonAsync"),
    plain("<JsonElement>();"),
  ];
}
