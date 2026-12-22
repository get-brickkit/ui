import { formatJson, PREVIEW_CHARS, type JsonValue } from "./format";
import { parsePartialJson } from "./partial-json";

export type ArgumentRow = {
  name: string;
  text: string;
  /** The value gets a box of its own. */
  long: boolean;
  /** The name and the value go one above the other. */
  wide: boolean;
  /** The model is still writing this one. */
  streaming: boolean;
};

/**
 * A call's arguments as rows, or null when they are not an object and should be
 * shown as text. Pass `partial` while the JSON is still arriving.
 */
export function argumentRows(
  value: JsonValue | undefined,
  partial?: string,
): ArgumentRow[] | null {
  const streaming = partial !== undefined;
  const known = streaming
    ? // Read again on every delta, so only the part that fits on screen.
      parsePartialJson(partial.slice(0, PREVIEW_CHARS)).value
    : value;
  if (known === undefined) return partial?.trim() ? null : [];
  if (known === null || typeof known !== "object" || Array.isArray(known)) {
    return null;
  }
  const entries = Object.entries(known);
  return entries.map(([name, each], index) => {
    const text = formatJson(each);
    const long = text.length > 160 || text.includes("\n");
    return {
      name,
      text,
      long,
      wide: long || name.length > 24,
      streaming: streaming && index === entries.length - 1,
    };
  });
}
