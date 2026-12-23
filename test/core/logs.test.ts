import { describe, expect, it } from "vitest";
import {
  bucketLines,
  fieldText,
  findLines,
  foldLines,
  headingOf,
  linesAround,
  newestFirst,
  plainText,
  readVolume,
  rowOnClose,
  searchFor,
  shownLine,
  showLines,
  summaryOf,
  toggleLevel,
  traceUrlOf,
  wordsIn,
  type LogLine,
} from "~registry/core/logs";

const line = (id: string, more: Partial<LogLine> = {}): LogLine => ({
  id,
  at: 0,
  level: "info",
  message: "order placed",
  service: "orders",
  ...more,
});
const ids = (lines: readonly LogLine[]) => lines.map(({ id }) => id).join("");

describe("text from outside", () => {
  it.each([
    ["colours", "\u001b[31;1mred\u001b[0m", "red"],
    ["colours in one byte", "\u009b31mred", "red"],
    ["a moved cursor", "safe\u001b[2K\u001b[1Agone", "safegone"],
    ["a title", "\u001b]0;evil\u0007words", "words"],
    [
      "a link",
      "\u001b]8;;https://evil.example\u001b\\here\u001b]8;;\u001b\\",
      "here",
    ],
    // Without an end it could hide everything after it.
    ["a title without an end", "a\u001b]0;all of this", "a0;all of this"],
    ["a colour without an end", "a\u001b[31", "a31"],
    ["a bell", "a\u0007b", "a\\u0007b"],
    ["a text that turns around", "a\u202eb", "a\\u202eb"],
    ["half of a command", "a\u001b", "a\\u001b"],
  ])("%s does nothing", (_, text, plain) => {
    expect(plainText(text)).toBe(plain);
  });

  it("is quick with a text that is made to be slow", () => {
    const started = performance.now();
    plainText("\u001b]".repeat(50_000));
    plainText(`\u001b[${"0".repeat(200_000)}`);
    findLines([line("a", { message: "a".repeat(200_000) })], "a:".repeat(5000));
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it("shows fields of every kind, also one named __proto__", () => {
    const fields = JSON.parse(
      '{"__proto__":"kept","n":0,"no":null,"deep":{"a":[1]},"\\u202e":"x"}',
    ) as NonNullable<LogLine["fields"]>;
    expect(shownLine(line("a", { fields })).fields).toEqual([
      { name: "__proto__", text: "kept" },
      { name: "n", text: "0" },
      { name: "no", text: "null" },
      { name: "deep", text: '{"a":[1]}' },
      { name: "\\u202e", text: "x" },
    ]);
  });
});

describe("search", () => {
  const lines = [
    line("a", { fields: { order: "ord_58232", status: 200 } }),
    line("b", {
      level: "error",
      message: "Payments took \u001b[31mtoo long\u001b[0m",
      service: "payments",
      fields: { order: "ord_1", total: "36.00 EUR", status: 500 },
    }),
    line("c", {
      level: "warn",
      message: "GET https://pay.example/a?b=1 at 10:32 [x](y) .* $&",
      service: "worker",
      fields: { level: "shown", constructor: "x" },
    }),
  ];
  const find = (search: string, service?: string) =>
    ids(findLines(lines, search, service));

  it.each([
    ["", "abc"],
    ["   ", "abc"],
    ["PAYMENTS long", "b"],
    ["placed order:ord_58", "a"],
    ["order:58232", ""],
    ["level:error", "b"],
    // The word on the button, too.
    ["level:warning", "c"],
    ["service:pay", "b"],
    ["status:5", "b"],
    ['"too long"', "b"],
    ['"long too"', ""],
    ['total:"36.00 e', "b"],
    // Nothing goes away while somebody types a field.
    ["level:", "abc"],
    ['order:"', "ab"],
    // A colon that is not about a field.
    ["https://pay.example", "c"],
    ["10:32", "c"],
    // No pattern, and no word that every object knows.
    [".*", "c"],
    ["[x](y)", "c"],
    ["$&", "c"],
    ["constructor:x", "c"],
    ["toString", ""],
    ["__proto__:x", ""],
    // The words of a terminal are not in the line.
    ["[31m", ""],
    ["\\", ""],
  ])("%s finds %s", (search, found) => {
    expect(find(search)).toBe(found);
  });

  it("takes one service, whatever the search says", () => {
    expect(find("", "worker")).toBe("c");
    expect(find("order:ord", "worker")).toBe("");
  });

  it("makes a search of a value that finds the line again", () => {
    for (const each of lines) {
      for (const { name, text } of shownLine(each).fields) {
        const found = findLines(lines, searchFor(name, text));
        expect(found, searchFor(name, text)).toContain(each);
      }
    }
    const awkward = [
      ['say "no"', 'a "quoted" value'],
      ["a:b", "x"],
      ["note", "two\nlines"],
      ["note", ""],
      ["note", `${"long ".repeat(200)}`],
    ] as const;
    for (const [name, text] of awkward) {
      const one = line("z", { fields: { [name]: text } });
      expect(findLines([one], searchFor(name, text))).toEqual([one]);
    }
  });

  it("marks words and phrases, and no fields", () => {
    expect(wordsIn('Payments level:error "too long"')).toEqual([
      "payments",
      "too long",
    ]);
  });
});

it("lists a line that came twice once, as it was the last time", () => {
  const again = [line("a"), line("b", { at: 2 }), line("a", { at: 3 })];
  expect(ids(newestFirst(again))).toBe("ab");
  expect(ids(findLines(again, "order"))).toBe("ab");
  // Two of the same moment stay in the order they came in.
  expect(ids(newestFirst([line("a"), line("b"), line("c")]))).toBe("cba");
});

it("shows the lines of the window, without the levels that are off", () => {
  const lines = [1, 2, 3, 4].map((at) =>
    line(String(at), { at, level: at === 3 ? "debug" : "info" }),
  );
  expect(ids(showLines(lines, { from: 2, to: 4 }))).toBe("32");
  expect(ids(showLines(lines, { from: 2, to: 4 }, ["debug"]))).toBe("2");
  expect(toggleLevel(["debug"], "debug")).toEqual([]);
  expect(toggleLevel(["debug"], "warn")).toEqual(["debug", "warn"]);
});

describe("folding", () => {
  const error = (id: string, at: number, more: Partial<LogLine> = {}) =>
    line(id, { at, level: "error", message: "it broke", ...more });
  const say = (lines: LogLine[], openId?: string) =>
    foldLines(lines, openId).map(({ line: { id }, times }) => `${id}${times}`);

  it("makes one row of a warning or an error that repeats", () => {
    const rows = foldLines([error("c", 30), error("b", 20), error("a", 10)]);
    expect(rows).toMatchObject([{ line: { id: "c" }, times: 3, firstAt: 10 }]);
    // One more is the same row, so nothing is drawn in another place.
    const more = foldLines([error("d", 40), error("c", 30), error("a", 10)]);
    expect(more[0]!.key).toBe(rows[0]!.key);
  });

  it("never folds an info line, and nothing that is only alike", () => {
    expect(say([line("a"), line("b")])).toEqual(["a1", "b1"]);
    expect(
      say([
        error("a", 5),
        error("b", 4, { service: "cart" }),
        error("c", 3, { level: "warn" }),
        error("d", 2, { level: "warn", message: "it broke again" }),
        line("e"),
        error("f", 1),
      ]),
    ).toEqual(["a1", "b1", "c1", "d1", "e1", "f1"]);
  });

  it("keeps a line that is open in a row that begins with it", () => {
    const lines = [error("c", 3), error("b", 2), error("a", 1)];
    expect(say(lines, "c")).toEqual(["c3"]);
    expect(say(lines, "b")).toEqual(["c1", "b2"]);
  });
});

it("says what came just before and after, and how long", () => {
  const lines = [0, 900, 1000, 2500, 80_000].map((at, index) =>
    line("abcde"[index]!, { at }),
  );
  const near = (id: string) =>
    linesAround(
      lines,
      lines.find((each) => each.id === id)!,
    ).map(({ line: { id: other }, offset }) => `${other} ${offset}`);
  expect(near("c")).toEqual([
    "e +1m 19s",
    "d +1.5s",
    "c here",
    "b −100ms",
    "a −1.0s",
  ]);
  expect(near("a")).toEqual(["c +1.0s", "b +900ms", "a here"]);
  expect(linesAround([], lines[0]!)).toEqual([]);
});

describe("what a line says", () => {
  it("shows the first fields in the row, and no id of a trace", () => {
    const fields = { trace: "x", order: "ord_1", ms: 1100, a: 1, b: 2 };
    expect(summaryOf(line("a", { fields }))).toEqual([
      "order=ord_1",
      "1.10s",
      "a=1",
    ]);
    const empty = { ms: "", duration_ms: " " };
    expect(summaryOf(line("a", { fields: empty }))).toEqual([
      "ms=",
      "duration_ms= ",
    ]);
  });

  it("has a heading for every message, and the rest when there is more", () => {
    const of = (message: string) => headingOf(line("a", { message }));
    expect(of("it broke")).toEqual({ heading: "It broke", rest: null });
    expect(of("")).toEqual({ heading: "No message", rest: null });
    expect(of("it broke\n  at charge")).toEqual({
      heading: "It broke",
      rest: "it broke\n  at charge",
    });
    expect(of("a".repeat(5000)).heading).toHaveLength(200);
    expect(of("a".repeat(5000)).rest).toHaveLength(5000);
  });

  it("cuts a long value, and says so", () => {
    expect(fieldText("a".repeat(5_000_000))).toMatch(
      /a… and 4,998,000 more characters$/,
    );
  });

  it("puts an id in an address as it is", () => {
    expect(traceUrlOf("/t/{trace}?a={trace}", "$& /?#")).toBe(
      "/t/%24%26%20%2F%3F%23?a=%24%26%20%2F%3F%23",
    );
    expect(traceUrlOf("/t/{trace}", "a\ud800")).toBe("/t/a%EF%BF%BD");
  });
});

describe("counts", () => {
  const lines = [
    line("a", { at: 500 }),
    line("b", { at: 1500, level: "error" }),
    line("c", { at: 1999, level: "debug" }),
    line("d", { at: 4000 }),
  ];
  const buckets = bucketLines(lines, { from: 0, to: 4000 }, 1000, [
    { from: 2500, to: 3500 },
  ]);
  const read = (
    window: { from: number; to: number } | null,
    hidden = ["debug"],
  ) => readVolume(buckets, 1000, window, hidden as never);
  const numbers = (volume: ReturnType<typeof read>) =>
    volume.counts.map(({ level, count }) => `${level} ${count}`).join();

  it("counts by level and time, and knows what nobody recorded", () => {
    expect(buckets.map(({ missing }) => missing)).toEqual([
      false,
      false,
      true,
      true,
    ]);
    expect(buckets[1]).toMatchObject({ error: 1, warn: 0, info: 0, debug: 1 });
    expect(numbers(read(null))).toBe("error 1,warn 0,info 1,debug 1");
    expect(numbers(read({ from: 1000, to: 2000 }))).toBe(
      "error 1,warn 0,info 0,debug 1",
    );
    // Not on the chart is not zero.
    expect(numbers(read({ from: 9000, to: 9900 }))).toContain("error –");
  });

  it("reads out the levels that are on", () => {
    const { textOf } = read(null);
    expect(buckets.map(textOf)).toEqual([
      "1 line, 0 errors",
      "1 line, 1 error",
      "No data",
      "No data",
    ]);
    expect(read(null, ["error"]).textOf(buckets[1]!)).toBe("1 line");
  });
});

it("knows the row of a line that folds away when it closes", () => {
  const broke = { level: "error" as const, message: "it broke" };
  const lines = [line("c", broke), line("b", broke), line("a", {})];
  const open = foldLines(lines, "b");
  expect(rowOnClose(open, 1)).toBe(0);
  expect(foldLines(lines)[0]!.key).toBe(open[1]!.key);
  expect(rowOnClose(foldLines(lines, "a"), 1)).toBe(1);
  expect(rowOnClose(foldLines(lines, "c"), 0)).toBe(0);
});
