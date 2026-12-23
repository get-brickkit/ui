import { act, cleanup, render, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useFrameLoop } from "@/lib/dither/motion";
import { DitherShader } from "@/lib/dither/shader";

// What we changed in our copy of dithercn's engine. See src/lib/dither/README.md.

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    () =>
      ({
        matches: false,
        addEventListener() {},
        removeEventListener() {},
      }) as unknown as MediaQueryList,
  );
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("starts and resumes with the time that has passed, and no jump", () => {
  let now = 1000;
  let tick: FrameRequestCallback = () => {};
  vi.spyOn(performance, "now").mockImplementation(() => now);
  vi.stubGlobal("requestAnimationFrame", (next: FrameRequestCallback) => {
    tick = next;
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  const deltas: number[] = [];
  renderHook(() => useFrameLoop((_, delta) => void deltas.push(delta)));
  for (let frame = 0; frame < 4; frame++) act(() => tick((now += 16)));
  expect(deltas).toEqual([0.032, 0.032]);
});

it("leaves nothing behind when a field does not compile", () => {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      tell: IntersectionObserverCallback;
      constructor(tell: IntersectionObserverCallback) {
        this.tell = tell;
      }
      observe() {
        this.tell(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          this as unknown as IntersectionObserver,
        );
      }
      disconnect() {}
    },
  );
  vi.spyOn(console, "error").mockImplementation(() => {});
  const left = new Set<object>();
  const made = (kind: string) => {
    const object = { kind };
    left.add(object);
    return object;
  };
  const gl = {
    FRAGMENT_SHADER: "fragment",
    VERTEX_SHADER: "vertex",
    createShader: (kind: string) => made(kind),
    createProgram: () => made("program"),
    deleteShader: (each: object | null) => each && left.delete(each),
    deleteProgram: (each: object | null) => each && left.delete(each),
    getShaderParameter: (each: { kind: string }) => each.kind === "vertex",
    getShaderInfoLog: () => "syntax error",
    isContextLost: () => false,
    getExtension: () => null,
    shaderSource() {},
    compileShader() {},
  };
  const create = vi
    .spyOn(HTMLCanvasElement.prototype, "getContext")
    .mockReturnValue(gl as never);
  render(<DitherShader field="not a field" animate={false} />);
  expect(create).toHaveBeenCalled();
  expect([...left]).toEqual([]);
});
