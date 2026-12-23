import type { RequestPart } from "./api-request";
import {
  call,
  escaper,
  hasSecret,
  inBraces,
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

const inside = escaper(inBraces);
const quoted = (text: string) => `"${inside(text)}"`;
/** For the inside of `format!`, where a brace is written twice. */
const inFormat = escaper(inBraces, { "{": "{{", "}": "}}" });
function written(parts: RequestPart[]) {
  const hides = hasSecret(parts);
  return quotedText(parts, {
    open: hides ? 'format!("' : '"',
    close: hides ? '")' : '"',
    inside: hides ? inFormat : inside,
    name: (secret) => `{${secretName(secret, "snake")}}`,
  });
}

const LITERALS: Literals = {
  text: quoted,
  secret: (words) => plain(secretName(words, "snake")),
  // A whole number has 32 bits unless it says otherwise.
  number: (value) =>
    Number.isSafeInteger(value) && Math.abs(value) > 0x7fffffff
      ? `${value}_i64`
      : typedNumber(value),
};

export function rustTokens(request: SampleCall): CodeToken[] {
  const { method, address, body } = request;
  const isOdd = method === "OPTIONS" || method === "TRACE";
  return [
    word("let"),
    plain(" response = reqwest::Client::"),
    call("new"),
    plain("()\n  ."),
    call(isOdd ? "request" : method.toLowerCase()),
    plain(`(${isOdd ? `reqwest::Method::${method}, ` : ""}`),
    ...written(address),
    plain(")\n"),
    ...withoutJsonType(request).flatMap(([name, parts]) => [
      plain("  ."),
      call("header"),
      plain("("),
      string(quoted(name)),
      plain(", "),
      ...written(parts),
      plain(")\n"),
    ]),
    ...(body?.kind === "text"
      ? [plain("  ."), call("body"), plain("("), ...written(body.parts)]
      : []),
    ...(body?.kind === "json"
      ? [
          plain("  ."),
          call("json"),
          plain("(&serde_json::"),
          call("json!"),
          plain("("),
          ...valueTokens(body.value, body.schema, LITERALS, "  "),
          plain(")"),
        ]
      : []),
    ...(body ? [plain(")\n")] : []),
    plain("  ."),
    call("send"),
    plain("()\n  ."),
    word("await"),
    plain("?;\n"),
    word("let"),
    plain(" data: serde_json::Value = response."),
    call("json"),
    plain("()."),
    word("await"),
    plain("?;"),
  ];
}
