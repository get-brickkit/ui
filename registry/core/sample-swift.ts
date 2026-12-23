import type { RequestPart } from "./api-request";
import {
  call,
  escaper,
  inBraces,
  plain,
  quotedText,
  secretName,
  string,
  typedNumber,
  valueTokens,
  word,
  type CodeToken,
  type Literals,
  type SampleCall,
} from "./sample-parts";

const inside = escaper(inBraces);
const quoted = (text: string) => `"${inside(text)}"`;
const written = (parts: RequestPart[]) =>
  quotedText(parts, {
    inside,
    name: (secret) => `\\(${secretName(secret, "camel")})`,
  });

const LITERALS: Literals = {
  // Swift does not guess the type of values that differ.
  object: () => ["[", "] as [String: Any]"],
  list: ["[", "] as [Any]"],
  emptyObject: "[String: Any]()",
  emptyList: "[Any]()",
  text: quoted,
  secret: (words) => plain(secretName(words, "camel")),
  null: "NSNull()",
  number: typedNumber,
};

export function swiftTokens(request: SampleCall): CodeToken[] {
  const { method, address, headers, body } = request;
  return [
    word("import"),
    plain(" Foundation\n\n"),
    word("var"),
    plain(" request = "),
    call("URLRequest"),
    plain("(url: URL(string: "),
    ...written(address),
    plain(")!)\n"),
    ...(method === "GET"
      ? []
      : [plain("request.httpMethod = "), string(`"${method}"`), plain("\n")]),
    ...headers.flatMap(([name, parts]) => [
      plain("request."),
      call("setValue"),
      plain("("),
      ...written(parts),
      plain(", forHTTPHeaderField: "),
      string(quoted(name)),
      plain(")\n"),
    ]),
    ...(body?.kind === "text"
      ? [
          plain("request.httpBody = Data("),
          ...written(body.parts),
          plain(".utf8)\n"),
        ]
      : []),
    ...(body?.kind === "json"
      ? [
          plain("request.httpBody = "),
          word("try"),
          plain(" JSONSerialization."),
          call("data"),
          plain("(withJSONObject: "),
          ...valueTokens(body.value, body.schema, LITERALS),
          plain(
            typeof body.value === "object" && body.value !== null
              ? ")\n"
              : ", options: .fragmentsAllowed)\n",
          ),
        ]
      : []),
    plain("\n"),
    word("let"),
    plain(" (body, _) = "),
    word("try await"),
    plain(" URLSession.shared."),
    call("data"),
    plain("(for: request)\n"),
    word("let"),
    plain(" data = "),
    word("try"),
    plain(" JSONSerialization."),
    call("jsonObject"),
    plain("(with: body)"),
  ];
}
