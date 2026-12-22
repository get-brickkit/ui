import { describe, expect, it } from "vitest";
import { argumentRows } from "~registry/core/arguments";
import {
  clipText,
  formatCountdown,
  formatDuration,
  formatPercent,
  revealHidden,
} from "~registry/core/format";
import { parsePartialJson } from "~registry/core/partial-json";

describe("formatting", () => {
  it.each([
    [-5, "0ms"],
    [999, "999ms"],
    [4250, "4.2s"],
    [59_990, "59.9s"],
    [185_000, "3m 05s"],
    [8_040_000, "2h 14m"],
  ])("%d ms reads %s", (ms, text) => {
    expect(formatDuration(ms)).toBe(text);
  });

  it("counts down to the end, not to one second before it", () => {
    expect(formatCountdown(1)).toBe("0:01");
    expect(formatCountdown(0)).toBe("0:00");
    expect(formatCountdown(3_600_000)).toBe("1:00:00");
  });

  it("never rounds up to 100%", () => {
    expect(formatPercent(0.999)).toBe("99.9%");
    expect(formatPercent(1)).toBe("100%");
    expect(formatPercent(null)).toBe("No results");
  });

  it("shows hidden characters and leaves emoji and words alone", () => {
    expect(revealHidden("safe\u202Egnp.exe")).toBe("safe\\u202egnp.exe");
    expect(revealHidden("r\u200Bm")).toBe("r\\u200bm");
    expect(revealHidden("a\u200Db")).toBe("a\\u200db");
    for (const fine of ["👩🏽‍💻 done", "می‌خواهم", "plain\n\ttext"]) {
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
