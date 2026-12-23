import {
  call,
  escaper,
  inFours,
  joinedText,
  plain,
  secretName,
  string,
  typedNumber,
  valueTokens,
  word,
  type CodeToken,
  type Literals,
  type SampleCall,
} from "./sample-parts";

const inside = escaper(inFours);
const quoted = (text: string) => `"${inside(text)}"`;

const LITERALS: Literals = {
  indent: "\t",
  object: () => ["map[string]any{", "}"],
  list: ["[]any{", "}"],
  emptyObject: "map[string]any{}",
  emptyList: "[]any{}",
  endsWithComma: true,
  text: quoted,
  secret: (words) => plain(secretName(words, "camel")),
  null: "nil",
  number: typedNumber,
};

const FAILS = [
  word("if"),
  plain(" err != nil {\n\tlog."),
  call("Fatal"),
  plain("(err)\n}\n"),
];

export function goTokens(request: SampleCall): CodeToken[] {
  const { method, address, headers, body } = request;
  const imports = ["encoding/json", "log", "net/http"];
  if (body?.kind === "json") imports.unshift("bytes");
  if (body?.kind === "text") imports.push("strings");
  return [
    word("import"),
    plain(" (\n"),
    ...imports.flatMap((name) => [
      plain("\t"),
      string(`"${name}"`),
      plain("\n"),
    ]),
    plain(")\n\n"),
    ...(body?.kind === "json"
      ? [
          plain("body, _ := json."),
          call("Marshal"),
          plain("("),
          ...valueTokens(body.value, body.schema, LITERALS),
          plain(")\n"),
        ]
      : []),
    plain("request, err := http."),
    call("NewRequest"),
    plain("("),
    string(`"${method}"`),
    plain(", "),
    ...joinedText(address, inside),
    ...(body?.kind === "json"
      ? [plain(", bytes."), call("NewReader"), plain("(body))\n")]
      : body
        ? [
            plain(", strings."),
            call("NewReader"),
            plain("("),
            ...joinedText(body.parts, inside),
            plain("))\n"),
          ]
        : [plain(", nil)\n")]),
    ...FAILS,
    ...headers.flatMap(([name, parts]) => [
      plain("request.Header."),
      call("Set"),
      plain("("),
      string(quoted(name)),
      plain(", "),
      ...joinedText(parts, inside),
      plain(")\n"),
    ]),
    plain("\nresponse, err := http.DefaultClient."),
    call("Do"),
    plain("(request)\n"),
    ...FAILS,
    word("defer"),
    plain(" response.Body."),
    call("Close"),
    plain("()\n\n"),
    word("var"),
    plain(" data any\n"),
    word("if"),
    plain(" err := json."),
    call("NewDecoder"),
    plain("(response.Body)."),
    call("Decode"),
    plain("(&data); err != nil {\n\tlog."),
    call("Fatal"),
    plain("(err)\n}"),
  ];
}
