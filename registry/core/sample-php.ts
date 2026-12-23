import type { RequestPart } from "./api-request";
import {
  call,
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

const inside = escaper(inBraces, { $: "\\$" });
const written = (parts: RequestPart[]) =>
  quotedText(parts, {
    inside,
    name: (secret) => `{$${secretName(secret, "camel")}}`,
  });

const LITERALS: Literals = {
  // An array with the keys 0, 1 and 2 is a list for PHP.
  object: (names) => [
    names.every((name, index) => name === String(index)) ? "(object) [" : "[",
    "]",
  ],
  emptyObject: "(object) []",
  text: (text) => `"${inside(text)}"`,
  colon: " => ",
  secret: (words) => plain(`$${secretName(words, "camel")}`),
};

export function phpTokens(request: SampleCall): CodeToken[] {
  const { method, address, headers, body } = request;
  const option = (name: string, ...value: CodeToken[]) => [
    plain(`  ${name} => `),
    ...value,
    plain(",\n"),
  ];
  const on = { text: "true", kind: "number" } as const;
  return [
    word("<?php"),
    plain("\n\n$curl = "),
    call("curl_init"),
    plain("("),
    ...written(address),
    plain(");\n"),
    call("curl_setopt_array"),
    plain("($curl, [\n"),
    ...(method === "GET"
      ? []
      : method === "HEAD"
        ? option("CURLOPT_NOBODY", on)
        : option("CURLOPT_CUSTOMREQUEST", string(`"${method}"`))),
    ...(headers.length > 0
      ? option(
          "CURLOPT_HTTPHEADER",
          plain("[\n"),
          ...headers.flatMap(([name, parts]) => [
            plain("    "),
            ...written([{ text: `${name}: ` }, ...parts]),
            plain(",\n"),
          ]),
          plain("  ]"),
        )
      : []),
    ...(body
      ? option(
          "CURLOPT_POSTFIELDS",
          ...(body.kind === "text"
            ? written(body.parts)
            : [
                call("json_encode"),
                plain("("),
                ...valueTokens(body.value, body.schema, LITERALS, "  "),
                plain(")"),
              ]),
        )
      : []),
    ...option("CURLOPT_RETURNTRANSFER", on),
    plain("]);\n$data = "),
    call("json_decode"),
    plain("("),
    call("curl_exec"),
    plain("($curl), "),
    on,
    plain(");"),
  ];
}
