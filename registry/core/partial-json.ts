import type { JsonValue } from "./format";

export type PartialJson = {
  /** What the text says so far, or `undefined` before the first value starts. */
  value: JsonValue | undefined;
  /** True when the text is a whole JSON document. */
  complete: boolean;
};

const MAX_DEPTH = 64;
const LITERALS: ReadonlyArray<readonly [string, JsonValue]> = [
  ["true", true],
  ["false", false],
  ["null", null],
];
const ESCAPES: Readonly<Record<string, string>> = {
  '"': '"',
  "\\": "\\",
  "/": "/",
  b: "\b",
  f: "\f",
  n: "\n",
  r: "\r",
  t: "\t",
};

/** Thrown where the text ends or stops being JSON; what was read so far stands. */
class Cut extends Error {}

/**
 * Reads JSON that is still arriving. Open strings, arrays and objects are
 * closed where the text ends, and a key without a value is left out. Never
 * throws: text that is not JSON gives the part before the mistake.
 */
export function parsePartialJson(text: string): PartialJson {
  try {
    return { value: JSON.parse(text) as JsonValue, complete: true };
  } catch {
    // Not whole yet.
  }

  let at = 0;
  let root: JsonValue | undefined;

  const space = () => {
    while (at < text.length && " \n\r\t".includes(text[at]!)) at++;
  };

  const readString = (set: (value: string) => void) => {
    at++;
    let out = "";
    while (at < text.length) {
      const char = text[at]!;
      if (char === '"') {
        at++;
        set(out);
        return;
      }
      if (char === "\\") {
        const code = text[at + 1];
        if (code === "u") {
          const hex = text.slice(at + 2, at + 6);
          if (!/^[\da-f]{4}$/i.test(hex)) break;
          out += String.fromCharCode(Number.parseInt(hex, 16));
          at += 6;
          continue;
        }
        const escaped = code === undefined ? undefined : ESCAPES[code];
        if (escaped === undefined) break;
        out += escaped;
        at += 2;
        continue;
      }
      out += char;
      at++;
    }
    set(out);
    throw new Cut();
  };

  const readValue = (set: (value: JsonValue) => void, depth: number) => {
    space();
    const char = text[at];
    if (char === undefined || depth > MAX_DEPTH) throw new Cut();
    if (char === '"') return readString(set);
    if (char === "[") {
      const list: JsonValue[] = [];
      set(list);
      at++;
      space();
      if (text[at] === "]") {
        at++;
        return;
      }
      for (;;) {
        const index = list.length;
        readValue((value) => (list[index] = value), depth + 1);
        space();
        const next = text[at++];
        if (next === "]") return;
        if (next !== ",") throw new Cut();
      }
    }
    if (char === "{") {
      const record: { [key: string]: JsonValue } = {};
      set(record);
      at++;
      space();
      if (text[at] === "}") {
        at++;
        return;
      }
      for (;;) {
        space();
        if (text[at] !== '"') throw new Cut();
        let key = "";
        readString((value) => (key = value));
        space();
        if (text[at++] !== ":") throw new Cut();
        readValue(
          // Assignment would treat a "__proto__" key as the prototype.
          (value) =>
            Object.defineProperty(record, key, {
              value,
              configurable: true,
              enumerable: true,
              writable: true,
            }),
          depth + 1,
        );
        space();
        const next = text[at++];
        if (next === "}") return;
        if (next !== ",") throw new Cut();
      }
    }
    for (const [word, value] of LITERALS) {
      const rest = text.slice(at, at + word.length);
      if (rest === word) {
        at += word.length;
        set(value);
        return;
      }
    }
    const number = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(
      text.slice(at, at + 64),
    );
    if (!number) throw new Cut();
    set(Number(number[0]));
    at += number[0].length;
  };

  try {
    readValue((value) => (root = value), 0);
  } catch (error) {
    if (!(error instanceof Cut)) throw error;
  }
  return { value: root, complete: false };
}
