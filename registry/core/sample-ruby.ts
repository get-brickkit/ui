import type { RequestPart } from "./api-request";
import {
  call,
  capital,
  escaper,
  inBraces,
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

// `#{x}`, `#$x` and `#@x` run what is in them.
const inside = escaper(inBraces, { "#": "\\#" });
const quoted = (text: string) => `"${inside(text)}"`;
const written = (parts: RequestPart[]) =>
  quotedText(parts, {
    inside,
    name: (secret) => `#{${secretName(secret, "snake")}}`,
  });

const LITERALS: Literals = {
  text: quoted,
  colon: " => ",
  secret: (words) => plain(secretName(words, "snake")),
  null: "nil",
};

export function rubyTokens(request: SampleCall): CodeToken[] {
  const { method, address, headers, body } = request;
  const isSafe = address[0]?.text.toLowerCase().startsWith("https:");
  return [
    word("require"),
    plain(" "),
    string('"json"'),
    plain("\n"),
    word("require"),
    plain(" "),
    string('"net/http"'),
    plain("\n\nuri = "),
    call("URI"),
    plain("("),
    ...written(address),
    plain(")\nrequest = Net::HTTP::"),
    call(capital(method)),
    plain(".new(uri)\n"),
    ...headers.flatMap(([name, parts]) => [
      plain("request["),
      string(quoted(name)),
      plain("] = "),
      ...written(parts),
      plain("\n"),
    ]),
    ...(body
      ? [
          plain("request.body = "),
          ...(body.kind === "text"
            ? written(body.parts)
            : [
                ...valueTokens(body.value, body.schema, LITERALS),
                plain("."),
                call("to_json"),
              ]),
          plain("\n"),
        ]
      : []),
    plain("\nresponse = Net::HTTP."),
    call("start"),
    plain(`(uri.host, uri.port${isSafe ? ", use_ssl: true" : ""}) `),
    word("do"),
    plain(" |http|\n  http."),
    call("request"),
    plain("(request)\n"),
    word("end"),
    plain("\ndata = JSON."),
    call("parse"),
    plain("(response.body)"),
  ];
}
