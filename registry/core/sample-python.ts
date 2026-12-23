import type { RequestPart } from "./api-request";
import { quoteJson } from "./format";
import {
  call,
  hasSecret,
  inFours,
  plain,
  quotedText,
  secretName,
  string,
  valueTokens,
  withoutJsonType,
  word,
  type CodeToken,
  type Literals,
  type SampleCall,
} from "./sample-parts";

const quoted = (text: string) => quoteJson(text, inFours);

function written(parts: RequestPart[]) {
  const hides = hasSecret(parts);
  return quotedText(parts, {
    open: hides ? 'f"' : '"',
    inside: (text) => {
      const inner = quoted(text).slice(1, -1);
      return hides ? inner.replaceAll(/[{}]/g, "$&$&") : inner;
    },
    name: (secret) => `{${secretName(secret, "snake")}}`,
  });
}

const LITERALS: Literals = {
  text: quoted,
  secret: (words) => plain(secretName(words, "snake")),
  true: "True",
  false: "False",
  null: "None",
};

export function pythonTokens(request: SampleCall): CodeToken[] {
  const { method, address, body } = request;
  // `requests` takes `json=None` for no body at all.
  const isNull = body?.kind === "json" && body.value === null;
  const headers = isNull ? request.headers : withoutJsonType(request);
  const isOdd = method === "OPTIONS" || method === "TRACE";
  return [
    word("import"),
    plain(" requests\n\nresponse = requests."),
    call(isOdd ? "request" : method.toLowerCase()),
    plain("(\n  "),
    ...(isOdd ? [string(`"${method}"`), plain(",\n  ")] : []),
    ...written(address),
    plain(",\n"),
    ...(headers.length > 0
      ? [
          plain("  headers={\n"),
          ...headers.flatMap(([name, parts]) => [
            plain("    "),
            string(quoted(name)),
            plain(": "),
            ...written(parts),
            plain(",\n"),
          ]),
          plain("  },\n"),
        ]
      : []),
    ...(body?.kind === "text"
      ? [plain("  data="), ...written(body.parts), plain(".encode(),\n")]
      : []),
    ...(isNull ? [plain("  data="), string('"null"'), plain(",\n")] : []),
    ...(body?.kind === "json" && !isNull
      ? [
          plain("  json="),
          ...valueTokens(body.value, body.schema, LITERALS, "  "),
          plain(",\n"),
        ]
      : []),
    plain(")\ndata = response."),
    call("json"),
    plain("()"),
  ];
}
