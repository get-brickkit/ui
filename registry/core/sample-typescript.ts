import type { RequestPart } from "./api-request";
import { quoteJson } from "./format";
import {
  call,
  hasSecret,
  plain,
  quotedText,
  secretName,
  string,
  valueTokens,
  word,
  type CodeToken,
  type Literals,
  type SampleCall,
} from "./sample-parts";

function written(parts: RequestPart[]) {
  const hides = hasSecret(parts);
  const quote = hides ? "`" : '"';
  return quotedText(parts, {
    open: quote,
    close: quote,
    inside: (text) => {
      const inner = quoteJson(text).slice(1, -1);
      return hides
        ? inner.replaceAll("`", "\\`").replaceAll("${", "\\${")
        : inner;
    },
    name: (secret) => `\${${secretName(secret, "camel")}}`,
  });
}

const LITERALS: Literals = {
  text: quoteJson,
  // Without the brackets, this name sets what the object inherits from.
  key: (name) => (name === "__proto__" ? `["__proto__"]` : quoteJson(name)),
  secret: (words) => plain(secretName(words, "camel")),
};

export function typescriptTokens(request: SampleCall): CodeToken[] {
  const { method, address, headers, body } = request;
  return [
    word("const"),
    plain(" response = "),
    word("await"),
    plain(" "),
    call("fetch"),
    plain("(\n  "),
    ...written(address),
    plain(",\n  {\n    method: "),
    string(`"${method}"`),
    plain(","),
    ...(headers.length > 0
      ? [
          plain("\n    headers: {"),
          ...headers.flatMap(([name, parts]) => [
            plain("\n      "),
            /^[A-Za-z]\w*$/.test(name) ? plain(name) : string(quoteJson(name)),
            plain(": "),
            ...written(parts),
            plain(","),
          ]),
          plain("\n    },"),
        ]
      : []),
    ...(body
      ? [
          plain("\n    body: "),
          ...(body.kind === "text"
            ? written(body.parts)
            : [
                call("JSON.stringify"),
                plain("("),
                ...valueTokens(body.value, body.schema, LITERALS, "    "),
                plain(")"),
              ]),
          plain(","),
        ]
      : []),
    plain("\n  },\n);\n"),
    word("const"),
    plain(" data = "),
    word("await"),
    plain(" response."),
    call("json"),
    plain("();"),
  ];
}
