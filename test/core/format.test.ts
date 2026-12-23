import { describe, expect, it } from "vitest";
import { argumentRows } from "~registry/core/arguments";
import {
  clipText,
  formatCountdown,
  formatDuration,
  formatLatency,
  formatPercent,
  formatRate,
  keysOf,
  revealHidden,
} from "~registry/core/format";
import { parsePartialJson } from "~registry/core/partial-json";

describe("formatting", () => {
  it.each([
    [-5, "0ms"],
    [999, "999ms"],
    [999.7, "1.0s"],
    [4250, "4.2s"],
    [59_990, "59.9s"],
    [185_000, "3m 05s"],
    [8_040_000, "2h 14m"],
  ])("%d ms reads %s", (ms, text) => {
    expect(formatDuration(ms)).toBe(text);
  });

  it.each([
    [0, "0ms"],
    [0.4, "<1ms"],
    [999, "999ms"],
    [1100, "1.10s"],
    [9_994, "9.99s"],
    [12_340, "12.3s"],
  ])("a request of %d ms took %s", (ms, text) => {
    expect(formatLatency(ms)).toBe(text);
  });

  it("does not round a small error rate away", () => {
    expect([0, 0.0004, 0.004, 0.13, 0.9996, 1].map(formatRate)).toEqual([
      "0.0%",
      "<0.1%",
      "0.4%",
      "13.0%",
      "99.9%",
      "100.0%",
    ]);
  });

  it("counts down to the end, not to one second before it", () => {
    expect(formatCountdown(1)).toBe("0:01");
    expect(formatCountdown(0)).toBe("0:00");
    expect(formatCountdown(3_600_000)).toBe("1:00:00");
  });

  it("never rounds up to 100%", () => {
    expect(formatPercent(0.999)).toBe("99.9%");
    expect(formatPercent(1)).toBe("100%");
  });

  it("never rounds a few passes down to 0%", () => {
    expect([0, 0.0004, 0.004, 0.0099, 0.034].map(formatPercent)).toEqual([
      "0%",
      "<0.1%",
      "0.4%",
      "1%",
      "3%",
    ]);
    expect(formatPercent(null)).toBe("No results");
  });

  it("shows hidden characters and leaves emoji and words alone", () => {
    expect(revealHidden("safe\u202Egnp.exe")).toBe("safe\\u202egnp.exe");
    expect(revealHidden("r\u200Bm")).toBe("r\\u200bm");
    expect(revealHidden("a\u200Db")).toBe("a\\u200db");
    // Tag characters spell a whole sentence, and variation selectors any bytes.
    expect(revealHidden("ls\u{e0072}\u{e006d}")).toBe("ls\\u{e0072}\\u{e006d}");
    expect(revealHidden("ok\ufe0f\ufe01")).toBe("ok\\ufe0f\\ufe01");
    expect(revealHidden("a\u{e0101}")).toBe("a\\u{e0101}");
    expect(revealHidden("😀\ufe0f\ufe0f")).toBe("😀\ufe0f\\ufe0f");
    // A joiner, fillers and an empty braille pattern, which draw nothing.
    for (const code of [
      "034f",
      "115f",
      "1160",
      "17b4",
      "17b5",
      "2800",
      "3164",
      "ffa0",
    ]) {
      const char = String.fromCodePoint(parseInt(code, 16));
      expect(revealHidden(`rm${char}x`)).toBe(`rm\\u${code}x`);
    }
    const scotland =
      "\u{1f3f4}\u{e0067}\u{e0062}\u{e0073}\u{e0063}\u{e0074}\u{e007f}";
    expect(revealHidden(`${scotland}\u{e0041}`)).toBe(`${scotland}\\u{e0041}`);
    for (const fine of [
      "👩🏽‍💻 done",
      "❤️‍🔥 1️⃣ ©️",
      scotland,
      "می‌خواهم",
      "葛\u{e0100}",
      "plain\n\ttext",
    ]) {
      expect(revealHidden(fine)).toBe(fine);
    }
  });

  it("does not cut an emoji in half", () => {
    expect(clipText("ab😀cd", 3)).toEqual({ text: "ab", hidden: 4 });
  });
});

describe("parsePartialJson", () => {
  const whole =
    '{"a":"x\\"y\\u00e9","b":[1,-2.5e3,{"c":null}],"d":true,"e":{},"f":[]}';

  it("reads every prefix without throwing, and only the whole is complete", () => {
    for (let end = 0; end <= whole.length; end++) {
      const { value, complete } = parsePartialJson(whole.slice(0, end));
      expect(complete).toBe(end === whole.length);
      if (end > 0) expect(typeof value).toBe("object");
    }
    expect(parsePartialJson(whole).value).toEqual(JSON.parse(whole));
  });

  it("closes what is open", () => {
    expect(parsePartialJson('{"path":"src/ma').value).toEqual({
      path: "src/ma",
    });
    expect(parsePartialJson('{"a":1,"b":[1,2').value).toEqual({
      a: 1,
      b: [1, 2],
    });
    expect(parsePartialJson('{"a":1,"b').value).toEqual({ a: 1 });
  });

  it("gives up on nonsense without an error", () => {
    expect(parsePartialJson("hello").value).toBeUndefined();
    expect(parsePartialJson("[".repeat(100_000)).complete).toBe(false);
  });

  it("treats __proto__ as an ordinary name", () => {
    const { value } = parsePartialJson('{"__proto__":{"x":1},"y":"z');
    expect(Object.keys(value as object)).toEqual(["__proto__", "y"]);
    expect(({} as { x?: number }).x).toBeUndefined();
    expect(argumentRows(value)?.map((row) => row.name)).toEqual([
      "__proto__",
      "y",
    ]);
  });
});

it("gives an id that comes again a key of its own", () => {
  expect(keysOf(["a", "b", "a", "a"])).toEqual(["a", "b", "a 2", "a 3"]);
  // Never the id of another item, before it or after it.
  expect(keysOf(["a 2", "a", "a", "a", "a 3"])).toEqual([
    "a 2",
    "a",
    "a 4",
    "a 5",
    "a 3",
  ]);
});
